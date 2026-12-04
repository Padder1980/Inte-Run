import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as RC from "../web/entry.ts";
import { searchParkruns, type ParkrunEntry } from "../src/plan/parkruns.ts";

/**
 * R4 IN THE APP — A PARKRUN AS A RACE (PLAN.md Track R, 2026-12-03). The owner: "a parkrun is one Saturday he picks", and
 * he wants "a built-in UK parkrun list".
 *
 * Held here, each piece lifted out of the BUILT page over the real engine: "A parkrun" in the one race finder (plan
 * setup's race page, the goal card, Manage plan's Add a race) wherever a 5K may be chosen; its panel — which parkrun,
 * which Saturday (the next eight, or a date box that takes only Saturdays), the read-back and the one way on; the main
 * race through racePick (race day held, the plan named after it); a smaller race inside a half plan, its name on screen
 * only; a 5K plan's "no room", said plainly with the checkpoint a parkrun already counts for; every control wired; and
 * "parkrun" in lower case. The engine half is test/parkrun-race.test.ts; the journey in a browser, parkrun-browser.
 */
const PAGE = readFileSync(new URL("../web/app.html", import.meta.url), "utf8");
const SRC = (() => {
  const at = PAGE.indexOf("function parkrunPanelHtml(");
  assert.ok(at > 0, "parkrunPanelHtml is not in the build — run node web/app.ts");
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
  const at = SRC.search(new RegExp("\\n(?:const|let) " + name + " = "));
  assert.ok(at >= 0, "no const " + name + " in the build");
  let d = 0;
  for (let i = at + 1; i < SRC.length; i++) {
    const c = SRC[i]!;
    if (c === "[" || c === "{" || c === "(") d++;
    else if (c === "]" || c === "}" || c === ")") d--;
    else if (c === ";" && d === 0) return SRC.slice(at + 1, i + 1);
  }
  throw new Error("unterminated const " + name);
}
const nocomment = (s: string) => s.replace(/^\s*\/\*[\s\S]*?\*\//gm, " ").replace(/^\s*\/\/[^\n]*$/gm, " ").replace(/(^|[^:'"\\])\/\/[^\n]*/g, "$1 ");
const ICON = { search: "<svg></svg>", chevDown: "<svg></svg>", chevLeft: "<svg></svg>" };
const ALL = ["5k", "10k", "half", "marathon"];
const ISO = (d: Date) => d.toISOString().slice(0, 10);
const addDays = (iso: string, n: number) => { const d = new Date(iso + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return ISO(d); };
const weekday = (iso: string) => new Date(iso + "T00:00:00Z").getUTCDay();
/** The next n Saturdays from a day, by the calendar — worked out here, not by the module under test. */
const nextSats = (from: string, n: number, to = "") => {
  const out: string[] = [];
  for (let d = from; out.length < n && (!to || d <= to); d = addDays(d, 1)) if (weekday(d) === 6) out.push(d);
  return out;
};
const TODAY = "2027-03-03"; // a Wednesday
const TOMORROW = addDays(TODAY, 1);
const SATS = nextSats(TOMORROW, 8);

const FINDER_FNS = ["esc", "raceEventOf", "raceDateLabel", "racePlaceLabel", "raceRowInner", "raceFromIso", "raceRowsHtml", "raceResultsHtml",
  "raceFinderHtml", "bRaceResultsHtml", "bRaceMisfit", "raceAwayLabel", "runDateLabelIso", "isoAdd",
  "parkrunSats", "parkrunRowsFor", "parkrunRowHtml", "parkrunMatchesHtml", "parkrunSatsHtml", "parkrunDraftEvent", "parkrunSumHtml",
  "parkrunPanelHtml", "parkrunPaint", "parkrunDateChange", "bRaceEasySats", "bRaceEasyOk"];
const FINDER_CONSTS = ["MONTHS", "RACE_BADGE", "RACE_CHIP", "RACE_POPULAR_FIRST", "RACE_FINDER", "B_RACE_IN_A_SENTENCE", "DIST_M"];

/** The named functions and consts in a sandbox, with profile, draft and state as the page has them. */
function box(fns: string[], consts: string[], extra: Record<string, unknown> = {}, today = TODAY) {
  const els: Record<string, any> = {};
  const env: Record<string, unknown> = { RC, ICON, $: (id: string) => els[id] || null, todayIso: () => today, ...extra };
  const ordered = consts.map((n) => ({ n, at: SRC.search(new RegExp("\\n(?:const|let) " + n + " = ")) })).sort((a, b) => a.at - b.at).map((c) => konst(c.n));
  const body = "let profile = { personalized: true, goalDist: 'half', raceDate: '2027-07-04' }, draft = { __f: {} }, state = { screen: 'wizard', wizStep: 0, wizErr: null };\n" +
    ordered.join("\n") + "\n" + fns.map(fn).join("\n") + "\n" +
    "return { " + fns.join(", ") + (consts.includes("RACE_FINDER") ? ", RACE_FINDER" : "") +
    ", get draft() { return draft; }, set draft(v) { draft = v; }, get state() { return state; }, get profile() { return profile; }, set profile(v) { profile = v; } };";
  const names = Object.keys(env);
  const api = new Function(...names, body)(...names.map((n) => env[n]));
  return Object.assign(api, { els });
}
const PR_ROW = /<button type="button" class="rf-row rf-pr" data-rfparkrun="([^"]*)">/g;
const prRows = (html: string) => [...html.matchAll(PR_ROW)].map((m) => m[1]!);
const WIN = { fromIso: addDays(TODAY, 8), toIso: "2027-06-06", distances: ["5k", "10k"] };

/* ── the list ─────────────────────────────────────────────────────────────────────────────────────────────────────── */

test("BLOCKER: 'A parkrun' heads the race list wherever a 5K may be chosen — the race page, the goal card and Add a race — and nowhere else", () => {
  const F = box(FINDER_FNS, FINDER_CONSTS);
  for (const shape of ["page", "card"]) {
    F.RACE_FINDER.page = shape === "page";
    for (const dists of [ALL, ["5k"], ["5k", "10k"], ["10k", "half"], ["half", "marathon"]]) for (const chip of [""].concat(dists)) {
      const html = F.raceResultsHtml("", chip, dists) as string;
      const want = dists.includes("5k") && (!chip || chip === "5k");
      assert.deepEqual(prRows(html), want ? [""] : [], shape + " [" + dists + "] chip " + (chip || "All") + ": the parkrun row is wrong");
      if (want) assert.ok(html.startsWith('<button type="button" class="rf-row rf-pr"'), shape + ": the parkrun row is not first");
    }
  }
  // Add a race: only while a 5K fits the plan and a Saturday is inside the window.
  F.RACE_FINDER.page = false;
  assert.deepEqual(prRows(F.bRaceResultsHtml("", "", WIN)), [""]);
  assert.deepEqual(prRows(F.bRaceResultsHtml("", "10k", WIN)), []);
  assert.deepEqual(prRows(F.bRaceResultsHtml("", "", { ...WIN, distances: ["10k"] })), [], "a parkrun is offered where a 5K does not fit the plan");
  const noSat = { fromIso: "2027-03-07", toIso: "2027-03-12", distances: ["5k"] }; // Sunday to Friday
  assert.deepEqual(nextSats(noSat.fromIso, 1, noSat.toIso), []);
  assert.deepEqual(prRows(F.bRaceResultsHtml("", "", noSat)), [], "a parkrun is offered in a window with no Saturday");
});

test("a search that names a parkrun offers THAT parkrun first, and says nothing about races not matching; any other search is the race list's", () => {
  const F = box(FINDER_FNS, FINDER_CONSTS);
  F.RACE_FINDER.page = true;
  for (const [q, name] of [["hartlepool parkrun", "Hartlepool parkrun"], ["Hartlepool parkr", "Hartlepool parkrun"], ["parkrun", ""], ["albert park run", "Albert parkrun"]]) {
    const html = F.raceResultsHtml(q, "", ALL) as string;
    assert.deepEqual(prRows(html), [name], q);
    assert.ok(html.startsWith('<button type="button" class="rf-row rf-pr"'), q + ": the parkrun is not first");
    assert.ok(!/No race in our list matches/.test(html), q + ": the runner asked for a parkrun and was told no race matches");
    assert.match(html, new RegExp('<span class="rf-name">' + (name || "A parkrun") + "</span>"));
  }
  assert.match(F.raceResultsHtml("hartlepool parkrun", "", ALL) as string, /Choose the Saturday<\/span>/);
  // Not a parkrun: the race list as it was, with no parkrun row (the built-in list is empty).
  const hart = F.raceResultsHtml("hart", "", ALL) as string;
  assert.deepEqual(prRows(hart), []);
  assert.match(hart, /data-rfpick="hartlepool-half-marathon-half-2027-05-23"/);
  assert.equal(F.raceResultsHtml("zzzz", "", ALL), '<p class="rf-note">No race in our list matches <b>zzzz</b>. Tap ‘Add it yourself’ below.</p>');
  // Under the 10K chip, or for a runner who may not choose a 5K, a parkrun is not offered even by name.
  assert.deepEqual(prRows(F.raceResultsHtml("hartlepool parkrun", "10k", ALL)), []);
  assert.deepEqual(prRows(F.raceResultsHtml("hartlepool parkrun", "", ["10k", "half"])), []);
  // Add a race: the same, and a named parkrun stands above the races that do not fit.
  const b = F.bRaceResultsHtml("hartlepool parkrun", "", WIN) as string;
  assert.deepEqual(prRows(b), ["Hartlepool parkrun"]);
  assert.ok(!/Don’t fit your plan|No race/.test(b), "a parkrun search in Add a race lists races that do not fit");
});

test("BLOCKER: the built-in list switches itself on the day it has rows — and until then nothing is drawn from it", () => {
  const LIST: ParkrunEntry[] = [
    { name: "Hartlepool parkrun", town: "Hartlepool", region: "North East" },
    { name: "Hart parkrun", town: "Fleet", region: "South East" },
    { name: "Albert parkrun", town: "Middlesbrough", region: "North East" },
  ];
  const ON = Object.assign({}, RC, { PARKRUN_DIRECTORY: LIST });
  const F = box(FINDER_FNS, FINDER_CONSTS, { RC: ON });
  F.RACE_FINDER.page = true;
  // A plain search finds the races first and then the parkruns that match, each a row of its own.
  const hart = F.raceResultsHtml("hart", "", ALL) as string;
  assert.deepEqual(prRows(hart), searchParkruns(LIST, "hart", 6).map((r) => r.name));
  assert.ok(hart.indexOf("data-rfpick=") < hart.indexOf("data-rfparkrun="), "the parkruns come before the races the runner typed for");
  // A search naming a parkrun puts the typed one first, and the list's other matches after it.
  assert.deepEqual(prRows(F.raceResultsHtml("hart parkrun", "", ALL) as string), ["Hart parkrun", "Hartlepool parkrun"]);
  // Under the name box: the list's matches, a tap fills the name.
  F.RACE_FINDER.pr = { shape: "page", name: "middles", date: "", err: "" };
  assert.match(F.parkrunMatchesHtml("middles") as string, /data-prname="Albert parkrun"[\s\S]*Middlesbrough, North East/);
  // The shipped app: the list is empty, and none of it shows.
  const OFF = box(FINDER_FNS, FINDER_CONSTS);
  OFF.RACE_FINDER.page = true;
  assert.equal(RC.PARKRUN_DIRECTORY.length, 0);
  assert.deepEqual(prRows(OFF.raceResultsHtml("hart", "", ALL) as string), []);
  assert.equal(OFF.parkrunMatchesHtml("hartlepool"), "");
});

/* ── the panel ────────────────────────────────────────────────────────────────────────────────────────────────────── */

test("BLOCKER: the panel — which parkrun, which Saturday (the next eight, or a date box that takes only Saturdays), the read-back, one way on", () => {
  const F = box(FINDER_FNS, FINDER_CONSTS);
  F.RACE_FINDER.pr = { shape: "page", name: "", date: "", err: "" };
  const empty = F.raceFinderHtml({ raceEvent: "", page: true }, ALL) as string;
  assert.match(empty, /^<div class="q rf-q rf-page" data-rfshape="page"><div class="rf"><div class="pr" id="prPanel">/);
  assert.ok(!/id="rfQ"/.test(empty), "the race search is drawn beside the parkrun panel");
  assert.match(empty, /<button type="button" class="mini-btn pr-back" data-prback>[^]*All races<\/button>/);
  assert.match(empty, /<label class="pr-l" for="prName">Which parkrun\?<\/label><input class="sel" id="prName" type="text"/);
  assert.match(empty, /<div class="pr-l" id="prSatL">Which Saturday\?<\/div>/);
  assert.deepEqual([...empty.matchAll(/data-prsat="([^"]+)"/g)].map((m) => m[1]), SATS, "the chips are not the next eight Saturdays from tomorrow");
  for (const d of SATS) assert.match(empty, new RegExp('data-prsat="' + d + '" aria-pressed="false" aria-label="Sat '));
  assert.match(empty, new RegExp('<input class="sel" id="prDate" type="date" value="" min="' + SATS[0] + '" step="7">'), "the date box does not start at the first Saturday, a week at a time, with no end");
  assert.match(empty, /<p class="rf-note pr-aff">Inte-Run is not affiliated with parkrun\.<\/p>/, "PLAN.md R4 item 4: the one line on parkrun itself");
  assert.ok(!/data-pruse/.test(empty), "a way on is offered before a parkrun and a Saturday are chosen");
  assert.match(empty, /Type the name of your parkrun, then pick the Saturday\./);
  // A name, no Saturday; a Saturday, no name; both.
  F.RACE_FINDER.pr.name = "hartlepool";
  assert.match(F.parkrunSumHtml(null) as string, /^<p class="rf-note">Now pick the Saturday\.<\/p>$/);
  F.RACE_FINDER.pr = { shape: "page", name: "", date: SATS[2], err: "" };
  assert.match(F.parkrunSumHtml(null) as string, /Now type the name of your parkrun\./);
  F.RACE_FINDER.pr.name = "hartlepool";
  const full = F.raceFinderHtml({ raceEvent: "", page: true }, ALL) as string;
  assert.match(full, new RegExp('data-prsat="' + SATS[2] + '" aria-pressed="true"'), "the chosen Saturday is not lit");
  assert.match(full, /<div class="rf-row rf-chosen"><span class="rf-badge" aria-hidden="true">5<\/span><span class="rf-txt"><span class="rf-name">Hartlepool parkrun<\/span>/, "the read-back is not the name as it will be saved");
  assert.ok(!/class="rf-place"/.test(full.slice(full.indexOf("rf-chosen"))), "a parkrun is given a place line the app does not know");
  assert.match(full, /Your plan will be called <b>Hartlepool parkrun Plan<\/b>\./);
  assert.match(full, /<button type="button" class="ctrl rf-manual-btn" data-pruse>Train for this parkrun<\/button>/);
  // The goal card says Use, and so does Add a race — which names no plan (a smaller race does not name the plan).
  F.RACE_FINDER.pr.shape = "card";
  assert.match(F.raceFinderHtml({ raceEvent: "" }, ALL) as string, /data-rfshape="card"[^]*data-pruse>Use this parkrun</);
  F.RACE_FINDER.pr = { shape: "b", name: "albert", date: nextSats(WIN.fromIso, 1)[0], err: "" };
  const b = F.raceFinderHtml({ bWin: WIN }, WIN.distances) as string;
  assert.match(b, /^<div class="q rf-q rf-page" data-rfshape="b" data-rfb>/);
  assert.deepEqual([...b.matchAll(/data-prsat="([^"]+)"/g)].map((m) => m[1]), nextSats(WIN.fromIso, 8, WIN.toIso), "Add a race's chips are not the window's Saturdays");
  const lastSat = nextSats(addDays(WIN.toIso, -6), 1)[0];
  assert.match(b, new RegExp('min="' + nextSats(WIN.fromIso, 1)[0] + '" max="' + lastSat + '" step="7"'), "Add a race's date box is not held to the window's Saturdays");
  assert.match(b, /Albert parkrun[^]*data-pruse>Use this parkrun</);
  assert.ok(!/Your plan will be called/.test(b), "a smaller race names the plan");
  // A panel opened in one finder is never drawn into another.
  F.RACE_FINDER.pr = { shape: "page", name: "x", date: "", err: "" };
  assert.match(F.raceFinderHtml({ raceEvent: "" }, ALL) as string, /id="rfQ"/, "the race page's panel was drawn into the goal card");
  assert.match(F.raceFinderHtml({ bWin: WIN }, WIN.distances) as string, /id="rfQ"/, "the race page's panel was drawn into Add a race");
  // And never for a runner who may not choose a 5K.
  assert.match(F.raceFinderHtml({ raceEvent: "", page: true }, ["10k", "half"]) as string, /id="rfQ"/);
});

test("BLOCKER: the date box takes a Saturday allowed here — anything else is refused with the reason, and nothing changes", () => {
  const F = box(FINDER_FNS, FINDER_CONSTS);
  F.RACE_FINDER.pr = { shape: "page", name: "hartlepool", date: SATS[1], err: "" };
  F.parkrunDateChange(addDays(SATS[4]!, 1));
  assert.equal(F.RACE_FINDER.pr.date, SATS[1], "a Sunday was taken");
  assert.match(F.RACE_FINDER.pr.err, /^Sun \d+ \w+ \d{4} is not a Saturday\. Pick a Saturday\.$/);
  F.parkrunDateChange(addDays(TODAY, -4));
  assert.equal(F.RACE_FINDER.pr.date, SATS[1], "a Saturday already past was taken");
  assert.match(F.RACE_FINDER.pr.err, /^Pick a Saturday from Sat /);
  const far = nextSats("2027-10-01", 1)[0]!; // a Saturday months ahead, past the chips: the date box's job
  F.parkrunDateChange(far);
  assert.deepEqual([F.RACE_FINDER.pr.date, F.RACE_FINDER.pr.err], [far, ""]);
  assert.equal(F.parkrunDraftEvent(null).date, far);
  // Add a race: after the window's last Saturday is too close to the main race.
  F.RACE_FINDER.pr = { shape: "b", name: "albert", date: "", err: "" };
  F.RACE_FINDER.b = WIN;
  const after = nextSats(addDays(WIN.toIso, 1), 1)[0]!;
  F.parkrunDateChange(after);
  assert.equal(F.RACE_FINDER.pr.date, "");
  assert.match(F.RACE_FINDER.pr.err, /^That is too close to your half marathon: pick a Saturday up to Sat /);
  // A day the box cannot have made (a typed 30 February) is refused, not taken.
  F.parkrunDateChange("2027-02-30");
  assert.equal(F.RACE_FINDER.pr.date, "");
  // Repainted in place, the name box untouched: the chips, the refusal, the read-back and the matches.
  const els = F.els as Record<string, any>;
  for (const id of ["prSats", "prErr", "prSum", "prList", "prName"]) els[id] = { innerHTML: "", textContent: "", value: "kept" };
  F.RACE_FINDER.pr = { shape: "page", name: "hartlepool", date: SATS[0], err: "" };
  F.RACE_FINDER.b = null;
  F.parkrunPaint();
  assert.match(els.prSats.innerHTML, new RegExp('data-prsat="' + SATS[0] + '" aria-pressed="true"'));
  assert.match(els.prSum.innerHTML, /Hartlepool parkrun/);
  assert.equal(els.prName.value, "kept", "the repaint touched the box the runner is typing in");
});

/* ── where it goes ────────────────────────────────────────────────────────────────────────────────────────────────── */

const PICK_FNS = ["parkrunUse", "parkrunDraftEvent", "parkrunSats", "raceFromIso", "racePick", "raceDraftHold", "wizRaceChosen", "raceEventOf",
  "raceFinderDists", "wizFieldVal", "goalsForAge", "currentAgeAnswer", "raceEventFor", "raceDayFixed", "bRaceEasyOk", "bRaceEasySats"];
function picker(over: Record<string, unknown> = {}) {
  const calls: string[] = [];
  const w = box(PICK_FNS, ["GOAL_BY_STATUS", "RACE_FINDER", "RACE_DRAFT_KEYS"],
    { wizAdvance: () => { calls.push("wizAdvance"); }, raceFinderRedraw: () => { calls.push("redraw"); }, renderRaceSheet: () => { calls.push("sheet"); },
      bRaceWindow: () => null, captureSetupFields: () => {}, RACE_DRAFT: null, ...over });
  w.draft = { status: "regular", __f: { s_age: "34", s_dist: "half", s_date: "2027-07-04", s_target: "1:55:00" } };
  return { w, calls };
}

test("BLOCKER: as the main race a parkrun goes where a listed race goes — racePick — and plan setup moves on; race day is then held", () => {
  const { w, calls } = picker();
  w.RACE_FINDER.pr = { shape: "page", name: "hartlepool", date: SATS[3], err: "" };
  assert.equal(w.parkrunUse(false), "");
  const ev = { kind: "parkrun", name: "Hartlepool parkrun", dist: "5k", date: SATS[3] };
  assert.deepEqual(JSON.parse(w.draft.__f.s_raceevent), ev, "the saved race is not PLAN.md's shape");
  assert.deepEqual([w.draft.__f.s_dist, w.draft.__f.s_date, w.draft.__f.s_target], ["5k", SATS[3], ""], "the goal is not a 5K on the Saturday (a half's target kept)");
  assert.deepEqual(calls, ["redraw", "wizAdvance"], "plan setup did not move on to the target");
  assert.equal(w.RACE_FINDER.pr, null, "the panel stayed open");
  assert.equal(w.draft.raceManual, "");
  assert.deepEqual(w.wizRaceChosen(), ev, "plan setup does not count the parkrun as the chosen race");
  // The save keeps it exactly while the goal is still its 5K and Saturday (raceEventFor, R1's one rule) …
  w.state.screen = "setup";
  assert.deepEqual(w.raceEventFor(false, "5k", SATS[3]), ev);
  assert.equal(w.raceEventFor(false, "5k", SATS[4]), null);
  // … and once it is the plan's race, race day is held as any named race's is (R1: raceDayFixed).
  w.profile = { personalized: true, goalDist: "5k", raceDate: SATS[3], raceEvent: ev };
  assert.deepEqual(w.raceDayFixed(), ev);
  // In the goal card it lands and the card redraws; nothing moves on.
  const card = picker();
  card.w.state.screen = "setup";
  card.w.RACE_FINDER.pr = { shape: "card", name: "Albert", date: SATS[0], err: "" };
  assert.equal(card.w.parkrunUse(false), "");
  assert.deepEqual(card.calls, ["redraw"]);
  assert.equal(JSON.parse(card.w.draft.__f.s_raceevent).name, "Albert parkrun");
});

test("BLOCKER: nothing is taken that is not a named parkrun on an allowed Saturday — said in the runner's words", () => {
  const { w, calls } = picker();
  w.RACE_FINDER.pr = { shape: "page", name: "", date: SATS[0], err: "" };
  assert.equal(w.parkrunUse(false), "Type the name of your parkrun.");
  w.RACE_FINDER.pr = { shape: "page", name: "parkrun", date: SATS[0], err: "" };
  assert.equal(w.parkrunUse(false), "Type the name of your parkrun.");
  w.RACE_FINDER.pr = { shape: "page", name: "hartlepool", date: "", err: "" };
  assert.equal(w.parkrunUse(false), "Pick the Saturday of your parkrun.");
  w.RACE_FINDER.pr = { shape: "page", name: "hartlepool", date: addDays(SATS[0]!, 1), err: "" };
  assert.equal(w.parkrunUse(false), "Pick the Saturday of your parkrun.", "a Sunday was taken");
  w.RACE_FINDER.pr = { shape: "page", name: "hartlepool", date: addDays(TODAY, -4), err: "" };
  assert.equal(w.parkrunUse(false), "Pick the Saturday of your parkrun.", "a past Saturday was taken");
  assert.deepEqual(calls, []);
  assert.equal(w.draft.__f.s_raceevent, undefined, "something was written");
  // racePick remakes a parkrun before writing it: a forged one (a Sunday, a name with no place) is refused.
  w.racePick({ kind: "parkrun", name: "Hartlepool parkrun", dist: "5k", date: addDays(SATS[0]!, 1) });
  w.racePick({ kind: "parkrun", name: " parkrun", dist: "5k", date: SATS[0] });
  assert.equal(w.draft.__f.s_raceevent, undefined, "racePick took a parkrun that is not one");
  // A 12–14 year old may choose a 5K only: a parkrun is theirs as well (PLAN.md: "allowed at every age from 12").
  const y = picker();
  y.w.draft = { status: "building", __f: { s_age: "13" } };
  assert.deepEqual(y.w.raceFinderDists(), ["5k"]);
  y.w.RACE_FINDER.pr = { shape: "page", name: "hartlepool", date: SATS[0], err: "" };
  assert.equal(y.w.parkrunUse(false), "");
  assert.equal(JSON.parse(y.w.draft.__f.s_raceevent).kind, "parkrun");
});

/* ── a smaller race inside a half plan (R3's sheet, the real engine) ──────────────────────────────────────────────── */

const B_FNS = ["isoAdd", "dmon", "runDateLabelIso", "esc", "applyProfile", "fitnessAsOfFor", "fitSigOf", "planStartIso", "blockStartIso", "holdBeforeStart",
  "firstShownWeek", "returnKind", "adoptPlan", "recompute", "normalizeWeekStarts", "computeToday", "planDefaultWeek",
  "profileImpact", "reentryKm", "bRaceWindow", "bRaceSoonestWhy", "bRaceAhead", "bRacePlaced", "raceKeyOf", "openRaceSheet", "renderRaceSheet",
  "saveRaceDraft", "cancelBRace", "plannedBreaksHtml", "loadAdjust", "legacySid", "sidKeys",
  "isBRaceSession", "bRaceEvent", "bRaceLabel", "sessionTitleShown", "bRaceSuggestion", "bRaceManual", "bRacePick", "bRaceMisfit",
  "bRaceResultsHtml", "raceSheetHtml", "wireRaceSheet", "raceFinderHtml", "raceResultsHtml", "raceRowsHtml", "raceRowInner",
  "raceEventOf", "raceDateLabel", "racePlaceLabel", "raceFromIso", "raceAwayLabel",
  "parkrunSats", "parkrunRowsFor", "parkrunRowHtml", "parkrunMatchesHtml", "parkrunSatsHtml", "parkrunDraftEvent", "parkrunSumHtml",
  "parkrunPanelHtml", "parkrunUse", "parkrunNoRoomHtml", "parkrunTestAhead", "parkrunDateChange", "parkrunPaint", "bRacePlacedAs", "bRaceEasyOk", "bRaceEasySats"];
const B_CONSTS = ["DAY_NAMES_FULL", "MONTHS", "MON_SHORT", "ADJ_QUALITY", "PRIMARY_TYPES", "B_RACE_NAME", "B_RACE_IN_A_SENTENCE", "ADJUST_KEY", "SKIP_KEEP_DAYS",
  "DIST_M", "RACE_BADGE", "RACE_CHIP", "RACE_POPULAR_FIRST", "RACE_FINDER"];
const mondayOf = (iso: string) => addDays(iso, -((weekday(iso) + 6) % 7));
function bSandbox(goal = "half", over: Record<string, unknown> = {}) {
  const MONDAY = mondayOf(TODAY), WED = addDays(MONDAY, 2), START = addDays(MONDAY, -35), RACE = addDays(MONDAY, 7 * 14 + 6);
  const store: Record<string, string> = {};
  const els: Record<string, any> = {};
  const $ = (id: string) => (els[id] ||= { id, innerHTML: "", value: "", onclick: null, onchange: null, classList: { add: () => {} } });
  const box: any = { els, toasts: [] as string[], calls: [] as string[], RACE,
    profile: { status: "regular", goalDist: goal, targetS: goal === "5k" ? 1440 : 6300, raceDate: RACE, startDateIso: START,
      longRunDay: 6, recentTimeS: 1500, noRecent: false, twoKmS: 0, daysPerWeek: 5, volKm: 40, strength: false, returning: false, age: 40, bRace: null } as any };
  const env: Record<string, unknown> = {
    RC, profile: box.profile, todayIso: () => WED, console: { warn: () => {}, log: () => {} }, $,
    document: { querySelectorAll: () => [] }, ensureSheet: () => {}, SHEET_CTX: null,
    localStorage: { getItem: (k: string) => (k in store ? store[k]! : null), setItem: (k: string, v: string) => { store[k] = String(v); }, removeItem: (k: string) => { delete store[k]; } },
    state: { dayOverride: {}, done: {}, planWeek: 1, selWeek: 0, selDay: 0, screen: "plan" },
    trainingYearsFor: () => 3, resolvedStatus: (p: any) => p.status, typeCeilingFor: () => undefined,
    experienceFor: () => "recreational", strengthPrefsOf: () => null, progActive: () => false,
    todayTicks: () => [], restoreTicks: () => {}, seedDone: () => {}, saveProfileStore: () => box.calls.push("save"),
    saveDayOverride: () => {}, closeSheet: () => box.calls.push("close"), render: () => {},
    ICON: { timer: "", rRace: "", cal: "", search: "<svg></svg>", chevDown: "<svg></svg>", chevLeft: "<svg></svg>" }, effortVar: () => "", sessionEffort: () => "easy",
    toast: (m: string) => box.toasts.push(m), toastUndo: (m: string, fn: () => void) => { box.toasts.push(m); box.undo = fn; },
    racePick: () => box.calls.push("racePick"), wizRaceChosen: () => null, wizAdvance: () => box.calls.push("wizAdvance"),
    roadLegsNow: () => null, roadOf: () => null, roadTestOffer: () => [], roadAnswerAt: () => null, weekMondayOf: mondayOf,
    roadMondayAfter: (iso: string, w: number) => addDays(iso, 7 * w), roadDayLabel: (iso: string) => iso, ...over,
  };
  const src = "let PLAN, RAW, FITNESS, CLASS, MASTERS, XWEEK = {}, RACE_DRAFT = null, SHEET_CTX_ = null;\n" +
    "let CURRENT_WEEK = 0, TODAY_DOW = 0, TODAY_IN_PLAN = false;\n" +
    B_CONSTS.map(konst).join("\n") + "\n" + B_FNS.map(fn).join("\n");
  const names = Object.keys(env);
  box.api = new Function(...names, src + "\nreturn {" + B_FNS.join(",") +
    ", raw: () => RAW, draft: () => RACE_DRAFT, setDraft: (d) => { RACE_DRAFT = d; }, RACE_FINDER };")(...names.map((n) => env[n]));
  box.api.recompute(); box.api.computeToday();
  return box;
}

test("BLOCKER: a parkrun inside a half plan — it lands in Add a race, says what it does, is saved with its name, and only the screen sees the name", () => {
  const b = bSandbox();
  const w = b.api.bRaceWindow();
  assert.ok(w && w.distances.includes("5k"), "a half plan 15 weeks out has no room for a 5K");
  b.api.openRaceSheet();
  assert.deepEqual(prRows(b.els.sheetBody.innerHTML), [""], "Add a race does not offer a parkrun in a half plan");
  // A Saturday past the window (in the taper) is not taken even if it reached the panel some other way than the date box.
  const taper = nextSats(addDays(w.toIso, 1), 1)[0]!;
  b.api.RACE_FINDER.pr = { shape: "b", name: "albert", date: taper, err: "" };
  b.api.RACE_FINDER.b = w;
  assert.equal(b.api.parkrunDraftEvent(w), null, "a Saturday in the taper is a parkrun the sheet would add");
  assert.equal(b.api.parkrunUse(true), "Pick the Saturday of your parkrun.");
  assert.equal(b.api.draft(), null, "a Saturday in the taper reached the sheet's draft");
  const sat = nextSats(w.fromIso, 3, w.toIso)[2]!;
  b.api.RACE_FINDER.pr = { shape: "b", name: "albert", date: sat, err: "" };
  b.api.RACE_FINDER.b = w;
  assert.equal(b.api.parkrunUse(true), "");
  const ev = { kind: "parkrun", name: "Albert parkrun", dist: "5k", date: sat };
  assert.deepEqual(b.api.draft(), { distance: "5k", dateIso: sat, event: ev });
  assert.equal(b.api.RACE_FINDER.pr, null);
  const sheet = b.els.sheetBody.innerHTML as string;
  assert.match(sheet, /<span class="rf-name">Albert parkrun<\/span>/, "the sheet does not show the parkrun picked");
  assert.match(sheet, new RegExp("Week \\d+: Albert parkrun on " + Number(sat.slice(8)) + " "), "the preview does not name the parkrun on its day");
  assert.match(sheet, /id="raceSave">Add this race</);
  b.api.saveRaceDraft();
  assert.deepEqual(b.profile.bRace, { distance: "5k", dateIso: sat, event: ev }, "the B-race is not saved with its parkrun");
  assert.equal(b.toasts.pop(), "Albert parkrun is in your plan.");
  // The engine: a 5K on the Saturday, the same weeks as an unnamed 5K on that day (the name never reaches it).
  const named = JSON.stringify(b.api.raw().weeks);
  const race = b.api.raw().weeks.flatMap((x: any) => x.sessions.map((s: any) => ({ s, x }))).find((o: any) => b.api.isBRaceSession(o.s));
  assert.ok(race, "no race session for the parkrun");
  assert.equal(race.x.secondaryRace.dateIso, sat);
  assert.equal(b.api.sessionTitleShown(race.s), "Albert parkrun", "the session is not shown under the parkrun's name");
  assert.ok(!/parkrun/.test(race.s.title), "the parkrun's name was written into the stored session title (doneKey uses it)");
  const plain = bSandbox();
  plain.profile.bRace = { distance: "5k", dateIso: sat };
  plain.api.recompute();
  assert.equal(JSON.stringify(plain.api.raw().weeks), named, "a named parkrun gives different weeks from an unnamed 5K on the same day");
  // It opens again as it was saved, and Change race goes back to the list.
  b.api.openRaceSheet();
  assert.match(b.els.sheetBody.innerHTML, /<h3 class="sheet-h">Your race<\/h3>[^]*Albert parkrun/);
  assert.deepEqual(b.api.bRaceEvent(b.profile.bRace), ev);
  assert.equal(b.api.bRaceLabel(b.profile.bRace), "Albert parkrun");
});

test("BLOCKER: a race the plan did not take is never said to be in your plan — the save is undone and the runner told (2026-12-03)", () => {
  // The owner's parkrun on a Base Saturday was saved and toasted "is in your plan" while the engine had dropped it (a road
  // asked only its race block: test/b-race-road.test.ts). Here an engine that drops every B-race stands in for any future
  // disagreement between the window the sheet offers and the weeks the engine builds.
  const drop = (o: any) => ({ ...o, secondaryRace: undefined });
  const R: any = {};
  for (const k of Object.keys(RC)) R[k] = (RC as any)[k];
  R.generatePlan = (a: any, g: any, o: any) => RC.generatePlan(a, g, drop(o));
  R.buildPlanSummary = (a: any, g: any, o: any) => RC.buildPlanSummary(a, g, drop(o));
  const b = bSandbox("half", { RC: R });
  const w = b.api.bRaceWindow();
  const sat = nextSats(w.fromIso, 3, w.toIso)[2]!;
  const weeks = JSON.stringify(b.api.raw().weeks);
  b.api.setDraft({ distance: "5k", dateIso: sat, event: { kind: "parkrun", name: "Albert parkrun", dist: "5k", date: sat } });
  b.api.saveRaceDraft();
  assert.equal(b.profile.bRace, null, "a race the plan did not take was kept in the profile");
  assert.ok(!b.toasts.some((t: string) => /is in your plan/.test(t)), "the runner was told a dropped race is in the plan");
  assert.equal(b.toasts.pop(), "That race could not go into your plan on that day — your plan is unchanged.");
  assert.equal(JSON.stringify(b.api.raw().weeks), weeks, "the plan is not what it was");
  assert.ok(!b.calls.includes("save") && !b.calls.includes("close"), "the save went ahead");
});

test("BLOCKER: on a plan that opens with Rebuild or walk-run, Add a race says WHY its first day is weeks away — not only when (his question, 2026-12-04)", () => {
  // The owner, from the parkrun sheet ("falls between 28 Dec and 9 May 2027", "Pick a Saturday from Sat 2 Jan 2027 on."):
  // "Is this because adding one before this date would sit outside the building block?" The engine keeps a race out of a
  // road's walk-run and Rebuild weeks (test/b-race-road.test.ts); the sheet now says so wherever it names the first day.
  const b = bSandbox();
  // A plan with no such weeks: the first day is tomorrow, and nothing is said about Rebuild anywhere.
  const plain = b.api.bRaceWindow();
  assert.equal(plain.fromIso, TOMORROW);
  assert.equal(b.api.bRaceSoonestWhy(plain), "", "a plan with no Rebuild weeks is given a reason about Rebuild");
  b.api.openRaceSheet();
  assert.match(b.els.sheetBody.innerHTML, /\. After that your taper starts\.<\/p>/, "the plain lead changed");
  assert.doesNotMatch(b.els.sheetBody.innerHTML, /your plan is in/);
  // The weeks before the Monday three weeks on marked Rebuild, as a road coming back lays them: the engine's own window
  // (which reads each week's stage) then opens on that Monday.
  const M = addDays(mondayOf(TODAY), 21);
  const weeks = b.api.raw().weeks;
  const lay = (f: (mon: string) => string) => weeks.forEach((x: any) => { x.stage = f(mondayOf(x.startDateIso)); });
  lay((mon) => (mon < M ? "rebuild" : "race"));
  const w = b.api.bRaceWindow();
  assert.equal(w.fromIso, M, "the window does not open on the first week after Rebuild");
  const why = "Before " + b.api.runDateLabelIso(M) + " your plan is in Rebuild: easy running only, so no races.";
  assert.equal(b.api.bRaceSoonestWhy(w), why);
  // 1. The sheet's lead: when, then why, then (the same day, his ruling) that a parkrun can still go in as an easy run,
  // then where it ends.
  const es = b.api.bRaceEasySats(w);
  assert.ok(es.length > 0 && es.every((d: string) => d >= TOMORROW && d < M && weekday(d) === 6), "no easy Saturdays in Rebuild: " + es);
  b.api.openRaceSheet();
  const lead = (b.els.sheetBody.innerHTML as string).match(/<p class="br-lead">([^<]*)<\/p>/)![1]!;
  assert.equal(lead, "A race that fits your plan is shorter than your half marathon and falls between " + b.api.runDateLabelIso(M) +
    " and " + b.api.runDateLabelIso(w.toIso) + ". " + why + " A parkrun can still go in then, as an easy run. After " +
    b.api.runDateLabelIso(w.toIso) + " your taper starts.");
  // 2. A race in the list before that day: greyed with the reason (only a parkrun goes in easy).
  assert.equal(b.api.bRaceMisfit({ dist: "5k", date: addDays(M, -2) }, w), "Too soon for your plan. " + why);
  // 3. The parkrun's Saturdays: the easy ones first, and the date box takes one.
  assert.deepEqual(b.api.parkrunSats(w, 8).slice(0, es.length), es, "the easy Saturdays are not offered first");
  b.api.RACE_FINDER.pr = { shape: "b", name: "hartlepool", date: "", err: "" };
  b.api.RACE_FINDER.b = w;
  b.api.parkrunDateChange(es[0]);
  assert.deepEqual([b.api.RACE_FINDER.pr.date, b.api.RACE_FINDER.pr.err], [es[0], ""], "an easy Saturday in Rebuild was refused");
  // ...and a Rebuild Saturday the engine would not take (its runs too short) is refused with that reason.
  b.api.RACE_FINDER.pr = { shape: "b", name: "hartlepool", date: "", err: "" };
  b.api.RACE_FINDER.b = Object.assign({}, w, { easyDays: w.easyDays.filter((d: string) => d !== es[es.length - 1]) });
  b.api.parkrunDateChange(es[es.length - 1]);
  assert.equal(b.api.RACE_FINDER.pr.err, es.length > 1 ? "Your runs aren’t long enough yet for a 5K that week, even an easy one. Pick a later Saturday."
    : "Pick a Saturday from " + b.api.raceDateLabel(addDays(M, 5)) + " on.");
  assert.equal(b.els.prErr.textContent, b.api.RACE_FINDER.pr.err, "the reason is not what the panel shows");
  assert.equal(b.api.RACE_FINDER.pr.date, "", "a Saturday the engine would not take was taken");
  // 4. Add it yourself: the note under the date says it too.
  b.api.RACE_FINDER.pr = null;
  b.api.bRaceManual();
  assert.ok((b.els.sheetBody.innerHTML as string).includes("’s. " + why + " Nothing is saved until you tap"), "the date form does not say why");
  // Walk-run, alone or before Rebuild: named as such — and no parkrun goes in there, so the date box says why.
  lay((mon) => (mon < M ? "walkrun2" : "race"));
  const ww = b.api.bRaceWindow();
  const whyWalk = "Before " + b.api.runDateLabelIso(M) + " your plan is in its walk-run weeks: walk-run and easy running only, so no races.";
  assert.equal(b.api.bRaceSoonestWhy(ww), whyWalk);
  assert.deepEqual(b.api.bRaceEasySats(ww), [], "a walk-run week offers an easy parkrun");
  b.api.RACE_FINDER.pr = { shape: "b", name: "hartlepool", date: "", err: "" };
  b.api.RACE_FINDER.b = ww;
  b.api.parkrunDateChange(addDays(M, -2));
  assert.equal(b.api.RACE_FINDER.pr.err, whyWalk + " Pick a Saturday from " + b.api.raceDateLabel(addDays(M, 5)) + " on.");
  assert.equal(b.api.RACE_FINDER.pr.date, "", "a Saturday in walk-run was taken");
  lay((mon) => (mon < addDays(M, -7) ? "walkrun2" : mon < M ? "rebuild" : "race"));
  assert.equal(b.api.bRaceSoonestWhy(b.api.bRaceWindow()), "Before " + b.api.runDateLabelIso(M) + " your plan is in its walk-run and Rebuild weeks: walk-run and easy running only, so no races.");
  // Rebuild that is already over (it ended before today): the first day is tomorrow again, and nothing is said.
  lay((mon) => (mon < mondayOf(TODAY) ? "rebuild" : "base"));
  const after = b.api.bRaceWindow();
  assert.equal(after.fromIso, TOMORROW);
  assert.equal(b.api.bRaceSoonestWhy(after), "", "a Rebuild that is over is still given as the reason");
});

test("BLOCKER: an easy parkrun in Rebuild — every Saturday offered is saved as an easy run, said so before and after, and shown under its name (his ruling, 2026-12-04)", () => {
  // His ruling: "allow an easy parkrun in Rebuild weeks". A runner back from a break, whose road (the real engine's roadFor,
  // for the very athlete and goal applyProfile builds) opens with Rebuild this week: Add a race offers its Saturdays, and
  // every one the sheet offers is placed by the engine as an easy 5K — the offer and the plan never disagree.
  const road = (_pf: any, ath: any, goal: any) => {
    const r = (RC as any).roadFor(ath, goal, goal.startDateIso);
    return r ? { stages: r.stages, rampWeeks: r.rampWeeks, destWeeks: r.destWeeks } : null;
  };
  const b = bSandbox("half", { effectiveRoad: road });
  Object.assign(b.profile, { returning: "break", road: { v: 1 }, startDateIso: addDays(mondayOf(TODAY), -7), volKm: 20 });
  b.api.recompute(); b.api.computeToday();
  assert.equal(b.api.raw().weeks[0].stage, "rebuild", "this runner's road no longer opens with Rebuild — pick another case");
  const w = b.api.bRaceWindow();
  const es = b.api.bRaceEasySats(w) as string[];
  assert.ok(es.length >= 2, "fewer than two easy Saturdays in Rebuild: " + es);
  const weekOf = (iso: string) => b.api.raw().weeks.find((x: any) => mondayOf(x.startDateIso) === mondayOf(iso));
  for (const d of es) {
    assert.ok(weekday(d) === 6 && d >= TOMORROW && d < w.fromIso, d + " is not a Saturday ahead, before the race window");
    assert.equal(weekOf(d).stage, "rebuild", d + " is not in Rebuild");
  }
  const before = JSON.stringify(b.api.raw().weeks);
  for (const sat of es) {
    b.api.RACE_FINDER.pr = { shape: "b", name: "hartlepool", date: "", err: "" };
    b.api.RACE_FINDER.b = w;
    b.api.parkrunDateChange(sat);
    assert.equal(b.api.parkrunUse(true), "", sat + ": the parkrun was not taken");
    const sheet = b.els.sheetBody.innerHTML as string;
    const lines = [...sheet.matchAll(/<span>([^<]*)<\/span>/g)].map((m) => m[1]!);
    assert.ok(lines.includes("Week " + weekOf(sat).index + ": Hartlepool parkrun on " + b.api.runDateLabelIso(sat) +
      ", at an easy, chatting pace, not raced: Rebuild weeks have no races."), sat + ": the sheet does not say it is run easy: " + lines);
    assert.ok(lines.includes("Everything else in your plan stays exactly as it is."), sat + ": " + lines);
    assert.ok(lines.some((l) => /^(It is part of your long run that day|Your easy run on (Monday|Tuesday|Wednesday|Thursday|Friday|Sunday) comes off|It takes the place of your easy run that day)/.test(l)),
      sat + ": the sheet does not say what it does to the week: " + lines);
    b.api.saveRaceDraft();
    assert.equal(b.toasts.pop(), "Hartlepool parkrun is in your plan, as an easy run.", sat);
    assert.equal(b.profile.bRace.dateIso, sat);
    assert.equal(b.api.bRacePlacedAs(), "easy", sat + ": not placed as an easy run");
    const mine = b.api.raw().weeks.flatMap((x: any) => x.sessions).filter((s: any) => b.api.isBRaceSession(s));
    assert.equal(mine.length, 1, sat + ": not one session is the parkrun");
    assert.ok(mine[0].easyRace && mine[0].type !== "race", sat + ": the parkrun is raced");
    assert.equal(b.api.sessionTitleShown(mine[0]), mine[0].type === "long" ? "Long run with Hartlepool parkrun" : "Hartlepool parkrun, easy");
    b.undo();
    assert.equal(JSON.stringify(b.api.raw().weeks), before, sat + ": Undo did not put the plan back");
  }
});

test("BLOCKER: a 5K plan has no room for a parkrun as a second race — said plainly, pointing to the checkpoint a parkrun already counts for", () => {
  const b = bSandbox("5k");
  assert.equal(b.api.bRaceWindow(), null, "a 5K plan offers a race inside it");
  b.api.openRaceSheet();
  const html = b.els.sheetBody.innerHTML as string;
  assert.match(html, /There is no room for another race in this plan/);
  assert.match(html, /<p class="br-lead"><b>A parkrun\?<\/b> A parkrun is a 5K, the same distance as your race, so this plan has no room for one as a race of its own\.<\/p>/);
  assert.deepEqual(prRows(html), [], "a 5K plan offers a parkrun row");
  // Not said in a plan for anything else (the sheet there has the parkrun in its list, or has no room for any 5K).
  assert.equal(bSandbox("10k").api.parkrunNoRoomHtml(), "");
  // On a road: the next checkpoint (the last week of a block, never race day's) — gated as the checkpoint is.
  const MON = mondayOf(TODAY);
  const legs = [{ i: 0, kind: "base", fromIso: addDays(MON, -21), endIso: addDays(MON, 7) },
    { i: 1, kind: "race", fromIso: addDays(MON, 7), endIso: addDays(MON, 35) }, { i: 2, kind: "race", fromIso: addDays(MON, 35), endIso: addDays(MON, 63) }];
  const road = (o: Record<string, unknown>) => bSandbox("5k", { roadLegsNow: () => legs, roadOf: () => ({ v: 1, stages: [] }), ...o }).api;
  const gated = road({ roadTestOffer: () => ["trial-2k"] }).parkrunNoRoomHtml() as string;
  assert.match(gated, new RegExp("It already has a place for one: your next checkpoint is the week of " + MON + ", and a parkrun can be its test run once your longest run is about 4\\.5 km\\.</p>$"));
  const open = road({ roadTestOffer: () => ["parkrun", "trial-2k"] }).parkrunNoRoomHtml() as string;
  assert.match(open, new RegExp("the week of " + MON + ", and a parkrun can be its test run\\.</p>$"));
  // This week's checkpoint already answered: the next one, four weeks on. Never the last block (race day is its end).
  const answered = road({ roadTestOffer: () => ["parkrun"], roadAnswerAt: (_r: unknown, iso: string) => (iso === addDays(MON, 7) ? { answer: "up" } : null) }).parkrunTestAhead();
  assert.deepEqual(answered, { iso: addDays(MON, 28), gated: false });
  const late = road({ roadTestOffer: () => ["parkrun"], todayIso: () => addDays(MON, 40) }).parkrunTestAhead();
  assert.equal(late, null, "race day's own week was offered as a checkpoint");
  // Never where the checkpoints cannot take a parkrun: "Just getting started", or back from injury (RC.blockTestsFor).
  assert.equal(road({ resolvedStatus: () => "new" }).parkrunTestAhead(), null);
  // (returnKind is the real one, lifted: the runner's own "back from injury" answer.)
  const hurt = bSandbox("5k", { roadLegsNow: () => legs, roadOf: () => ({ v: 1, stages: [] }), roadTestOffer: () => ["parkrun"] });
  assert.ok(hurt.api.parkrunTestAhead(), "the fixture offers no checkpoint before the injury answer");
  hurt.profile.returning = "injury";
  assert.equal(hurt.api.parkrunTestAhead(), null, "a runner back from injury is pointed to a parkrun test");
  assert.ok(!/checkpoint/.test(b.api.parkrunNoRoomHtml()), "a plan with no road is told about a checkpoint");
});

/* ── wired, and the wording ───────────────────────────────────────────────────────────────────────────────────────── */

test("BLOCKER: every control the parkrun row and panel draw is wired — and Next on the race page takes a finished panel", () => {
  const F = box(FINDER_FNS, FINDER_CONSTS, { RC: Object.assign({}, RC, { PARKRUN_DIRECTORY: [{ name: "Albert parkrun", town: "Middlesbrough", region: "" }] }) });
  const drawn: string[] = [];
  F.RACE_FINDER.page = true;
  drawn.push(F.raceResultsHtml("", "", ALL), F.raceResultsHtml("albert parkrun", "", ALL));
  for (const shape of ["page", "card", "b"]) {
    F.RACE_FINDER.pr = { shape, name: "albe", date: SATS[1], err: "" };
    drawn.push(shape === "b" ? F.raceFinderHtml({ bWin: WIN }, WIN.distances) : F.raceFinderHtml({ raceEvent: "", page: shape === "page" }, ALL));
    F.RACE_FINDER.pr = { shape, name: "Hartlepool", date: nextSats(WIN.fromIso, 1)[0], err: "" };
    drawn.push(shape === "b" ? F.raceFinderHtml({ bWin: WIN }, WIN.distances) : F.raceFinderHtml({ raceEvent: "", page: shape === "page" }, ALL));
  }
  const html = drawn.join("\n");
  const attrs = new Set([...html.matchAll(/<button[^>]*\sdata-(pr[a-z]+|rfparkrun)[=> ]/g)].map((m) => m[1]!));
  assert.deepEqual([...attrs].sort(), ["prback", "prname", "prsat", "pruse", "rfparkrun"], "the sweep did not draw every parkrun control");
  const src = nocomment(fn("wireRaceFinder"));
  for (const a of attrs) assert.ok(src.includes('closest("[data-' + a + ']")'), "a data-" + a + " button is drawn and nothing listens for it");
  for (const id of [...html.matchAll(/<input[^>]* id="(pr[A-Za-z]+)"/g)].map((m) => m[1]!)) {
    assert.ok(src.includes('.id === "' + id + '"'), "the " + id + " box is drawn and nothing listens to it");
  }
  // Driven: the real delegated listeners on a recording document.
  const calls: string[] = [];
  const listeners: Record<string, (ev: unknown) => void> = {};
  const els: Record<string, any> = { prDate: { value: "x" }, prName: { value: "" } };
  const rec = (name: string) => (...a: unknown[]) => { calls.push(name + "(" + a.map((x) => JSON.stringify(x)).join(",") + ")"); };
  const env: Record<string, unknown> = {
    document: { addEventListener: (type: string, f: (ev: unknown) => void) => { listeners[type] = f; } },
    state: { screen: "wizard" }, $: (id: string) => els[id] || null, setTimeout: (f: () => void) => f(), clearTimeout: () => {},
    parkrunOpen: rec("parkrunOpen"), raceFinderRepaint: rec("raceFinderRepaint"), parkrunPaint: rec("parkrunPaint"), parkrunUse: (inB: boolean) => { calls.push("parkrunUse(" + inB + ")"); return "Type the name of your parkrun."; },
    parkrunDateChange: rec("parkrunDateChange"), openRaceConfirm: rec("openRaceConfirm"), racePick: rec("racePick"), bRacePick: rec("bRacePick"),
    raceResultsHtml: () => "", raceFinderDists: () => ALL,
  };
  const names = Object.keys(env);
  const R = new Function(...names, "let RACE_FINDER_WIRED = false;\n" + konst("RACE_FINDER") + "\n" + fn("wireRaceFinder") + "\nwireRaceFinder(); return RACE_FINDER;")(...names.map((n) => env[n]));
  const click = (attr: string, value = "", within: Record<string, unknown> = {}) => {
    const hit = { getAttribute: (k: string) => (k === "data-" + attr ? value : null) };
    listeners.click!({ target: { closest: (sel: string) => (sel === "[data-" + attr + "]" ? hit : (within[sel] as unknown) || null) } });
  };
  const shapeOf = (s: string) => ({ "[data-rfshape]": { getAttribute: () => s } });
  click("rfparkrun", "Hartlepool parkrun", shapeOf("page"));
  click("rfparkrun", "", { ...shapeOf("b"), "[data-rfb]": {} });
  assert.deepEqual(calls.splice(0), ['parkrunOpen("Hartlepool parkrun","page")', 'parkrunOpen("","b")']);
  R.pr = { shape: "page", name: "hart", date: "", err: "x" };
  click("prsat", SATS[2]);
  assert.deepEqual([R.pr.date, R.pr.err, els.prDate.value], [SATS[2], "", ""], "a Saturday chip is not taken, or the date box kept another day");
  click("prname", "Albert parkrun");
  assert.deepEqual([R.pr.name, els.prName.value], ["Albert parkrun", "Albert parkrun"]);
  click("pruse", "", { "[data-rfb]": {} });
  assert.equal(R.pr.err, "Type the name of your parkrun.", "Use's refusal is not shown");
  click("prback", "", { "[data-rfb]": {} });
  assert.equal(R.pr, null);
  assert.deepEqual(calls.splice(0), ["parkrunPaint()", "parkrunPaint()", "parkrunUse(true)", "parkrunPaint()", "raceFinderRepaint(true)"]);
  R.pr = { shape: "page", name: "", date: "", err: "" };
  listeners.input!({ target: { id: "prName", value: "hartlepool" } });
  listeners.change!({ target: { id: "prDate", value: SATS[5] } });
  assert.equal(R.pr.name, "hartlepool");
  assert.deepEqual(calls.splice(0), ["parkrunPaint()", 'parkrunDateChange("' + SATS[5] + '")']);
  // Next on plan setup's race page takes the panel by the same function as its button, before the page's own check.
  const next = nocomment(fn("wizNext"));
  assert.match(next, /if \(id === "race" && RACE_FINDER\.pr && RACE_FINDER\.pr\.shape === "page" && !wizRaceChosen\(\)\) \{\s*const why = parkrunUse\(false\);/);
  assert.ok(next.indexOf("parkrunUse(false)") < next.indexOf("wizStepError(id)"), "Next checks the race page before taking the parkrun");
});

test("BLOCKER: 'parkrun' is written in lower case — never in the app's strings with a capital, and never inside a small-caps heading", () => {
  // Every string literal in the runtime script (comments stripped), and every CSS rule for the parkrun's panel.
  const code = nocomment(SRC);
  const literals = [...code.matchAll(/'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"/g)].map((m) => m[0]);
  const bad = literals.filter((s) => /park ?run/i.test(s) && /Park ?[Rr]un|PARK ?RUN|park ?Run/.test(s));
  assert.deepEqual(bad, [], "parkrun written with a capital");
  const F = box(FINDER_FNS, FINDER_CONSTS);
  F.RACE_FINDER.page = true;
  const drawn = [F.raceResultsHtml("", "", ALL), F.raceResultsHtml("hartlepool parkrun", "", ALL), F.bRaceResultsHtml("", "", WIN)].join("");
  for (const m of drawn.matchAll(/<div class="rf-h">([^<]*)<\/div>/g)) assert.ok(!/parkrun/i.test(m[1]!), "a parkrun heading in small caps: " + m[1]);
  const css = (PAGE.match(/<style>[\s\S]*?<\/style>/) || [""])[0];
  for (const rule of css.match(/\.pr[a-z-]*[^{}]*\{[^}]*\}/g) || []) assert.ok(!/text-transform:\s*uppercase/.test(rule), "a parkrun style prints in capitals: " + rule);
  // No logo: nothing drawn for a parkrun is an image.
  F.RACE_FINDER.pr = { shape: "page", name: "hartlepool", date: SATS[0], err: "" };
  assert.ok(!/<img|background-image/.test(F.raceFinderHtml({ raceEvent: "", page: true }, ALL)), "the parkrun panel draws an image");
});
