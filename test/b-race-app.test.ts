import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import * as RC from "../web/entry.ts";
import { RACE_DIRECTORY, RACE_DIRECTORY_AS_OF } from "../src/plan/race-directory.ts";

/**
 * STAGE B7 IN THE APP: "Add a race" on Manage plan — window-bounded pickers, a preview in the runner's own weeks,
 * one commit and one Undo, a row under Planned breaks with its Cancel, and every race session read at its own
 * distance. The engine's half is test/b-race.test.ts.
 * R3 (PLAN.md Track R, 2026-12-03 — the owner: "Manage plan › Add a race does not offer the race search"): the sheet
 * opens on R2's race list limited to what fits the plan, greys what does not with the reason, keeps "Add it yourself"
 * as the old form, and a race from the list keeps its name — on screen only, never in the engine or a stored title.
 *
 * The real applyProfile, adoptPlan, the sheet, its save, the cancel and the Planned breaks list, lifted out of the
 * built page over the real engine. The DOM is a stand-in that keeps what the sheet writes and the handlers it wires,
 * so the test taps the same controls the runner does.
 */

const PAGE = fileURLToPath(new URL("../web/app.html", import.meta.url));
function appScript(): string {
  const html = readFileSync(PAGE, "utf8");
  const marker = html.indexOf("function renderRaceSheet(");
  assert.ok(marker >= 0, "renderRaceSheet is not in the build — run node web/app.ts");
  const open = html.lastIndexOf("<script>", marker), close = html.indexOf("</script>", marker);
  return html.slice(open + 8, close);
}
const SRC = appScript();
function fnBody(name: string): string {
  const at = SRC.indexOf("function " + name + "(");
  assert.ok(at >= 0, "no function " + name + " in the build");
  let d = 0;
  for (let i = SRC.indexOf("{", at); i < SRC.length; i++) {
    if (SRC[i] === "{") d++;
    else if (SRC[i] === "}") { d--; if (!d) return SRC.slice(at, i + 1); }
  }
  throw new Error("unbalanced braces in " + name);
}
function constStmt(name: string): string {
  const at = SRC.search(new RegExp("^(?:const|let) " + name + " = ", "m"));
  assert.ok(at >= 0, "no const " + name + " in the build");
  let d = 0;
  for (let i = at; i < SRC.length; i++) {
    const c = SRC[i]!;
    if (c === "[" || c === "{" || c === "(") d++;
    else if (c === "]" || c === "}" || c === ")") d--;
    else if (c === ";" && d === 0) return SRC.slice(at, i + 1);
  }
  throw new Error("unterminated const " + name);
}
const decomment = (s: string) =>
  s.replace(/^\s*\/\*[\s\S]*?\*\//gm, " ").replace(/(^|[^:'"\\])\/\/[^\n]*/g, "$1 ");

const ISO = (d: Date) => d.toISOString().slice(0, 10);
const addDays = (iso: string, n: number) => { const d = new Date(iso + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return ISO(d); };
const mondayOf = (iso: string) => addDays(iso, -((new Date(iso + "T00:00:00Z").getUTCDay() + 6) % 7));
/** A fifteen-week half that began five weeks before the Monday given, seen on that week's Wednesday. */
const datesFor = (monday: string) => ({ MONDAY: monday, WED: addDays(monday, 2), START: addDays(monday, -35), RACE: addDays(monday, 7 * 14 + 6) });
const { MONDAY, WED, START, RACE } = datesFor(mondayOf(ISO(new Date())));
/**
 * R3's list is the REAL directory, whose dates are fixed, so its tests stand on a week DERIVED from it rather than on
 * today: eight weeks before the first popular 5K or 10K at least eight weeks after the list was checked. A refreshed list
 * moves the fixture with it instead of stranding it in the past.
 */
const LIST_P = RACE_DIRECTORY.filter((r) => r.popular === true && (r.dist === "5k" || r.dist === "10k") && r.date >= addDays(RACE_DIRECTORY_AS_OF, 56))
  .sort((a, b) => (a.date < b.date ? -1 : 1))[0]!;
assert.ok(LIST_P, "the directory has no popular 5K or 10K two months after it was checked");
const LIST = datesFor(addDays(mondayOf(LIST_P.date), -56));

const FNS = ["isoAdd", "dmon", "runDateLabelIso", "esc", "applyProfile", "fitnessAsOfFor", "fitSigOf", "planStartIso", "blockStartIso", "holdBeforeStart",
  "firstShownWeek", "returnKind", "adoptPlan", "recompute", "normalizeWeekStarts", "computeToday", "planDefaultWeek",
  "profileImpact", "reentryKm", "bRaceWindow", "bRaceSoonestWhy", "weekMondayOf", "bRaceAhead", "bRacePlaced", "raceKeyOf", "openRaceSheet", "renderRaceSheet",
  "saveRaceDraft", "cancelBRace", "plannedBreaksHtml", "loadAdjust", "legacySid", "sidKeys",
  // R3: the sheet's three states, the finder it reuses, and the name.
  "isBRaceSession", "bRaceEvent", "bRaceLabel", "sessionTitleShown", "bRaceSuggestion", "bRaceManual", "bRacePick", "bRaceMisfit",
  "bRaceResultsHtml", "raceSheetHtml", "wireRaceSheet", "raceFinderHtml", "raceResultsHtml", "raceRowsHtml", "raceRowInner",
  // R4: the list offers a parkrun (its row), and a 5K plan's no-room sheet says why a parkrun cannot be a second race.
  "parkrunSats", "parkrunRowsFor", "parkrunRowHtml", "parkrunNoRoomHtml", "parkrunTestAhead",
  "raceEventOf", "raceDateLabel", "racePlaceLabel", "raceFromIso", "raceAwayLabel", "bRacePlacedAs", "bRaceEasyOk", "bRaceEasySats"];
const CONSTS = ["MONTHS", "MON_SHORT", "ADJ_QUALITY", "PRIMARY_TYPES", "B_RACE_NAME", "B_RACE_IN_A_SENTENCE", "ADJUST_KEY", "SKIP_KEEP_DAYS",
  "DIST_M", "RACE_BADGE", "RACE_CHIP", "RACE_POPULAR_FIRST", "RACE_FINDER"];

function sandbox(o: { goal?: string; raceDate?: string; bRace?: unknown; at?: ReturnType<typeof datesFor> } = {}) {
  const at = o.at || { MONDAY, WED, START, RACE };
  const clock = { today: at.WED };
  const store: Record<string, string> = {};
  const els: Record<string, any> = {};
  const $ = (id: string) => (els[id] ||= { id, innerHTML: "", value: "", onclick: null, onchange: null, classList: { add: () => {} } });
  const box: any = { clock, els, toasts: [] as string[], undo: null as null | (() => void), calls: [] as string[],
    profile: { status: "regular", goalDist: o.goal || "half", targetS: 6300, raceDate: o.raceDate || at.RACE, startDateIso: at.START,
      longRunDay: 6, recentTimeS: 1500, noRecent: false, twoKmS: 0, daysPerWeek: 5, volKm: 40, strength: false, returning: false,
      age: 40, bRace: o.bRace ?? null } as any };
  const env: Record<string, unknown> = {
    RC, profile: box.profile, todayIso: () => clock.today, console: { warn: () => {}, log: () => {} }, $,
    document: { querySelectorAll: () => [] }, ensureSheet: () => {}, SHEET_CTX: null,
    localStorage: { getItem: (k: string) => (k in store ? store[k]! : null), setItem: (k: string, v: string) => { store[k] = String(v); }, removeItem: (k: string) => { delete store[k]; } },
    state: { dayOverride: {}, done: {}, planWeek: 1, selWeek: 0, selDay: 0 },
    trainingYearsFor: () => 3, resolvedStatus: (p: any) => p.status, typeCeilingFor: () => undefined,
    experienceFor: () => "recreational", strengthPrefsOf: () => null, progActive: () => false,
    todayTicks: () => [], restoreTicks: () => {}, seedDone: () => box.calls.push("seedDone"), saveProfileStore: () => box.calls.push("save"),
    saveDayOverride: () => {}, closeSheet: () => box.calls.push("close"), render: () => {},
    ICON: { timer: "", rRace: "", cal: "", search: "<svg></svg>", chevDown: "<svg></svg>" }, effortVar: () => "", sessionEffort: () => "easy",
    toast: (m: string) => box.toasts.push(m), toastUndo: (m: string, fn: () => void) => { box.toasts.push(m); box.undo = fn; },
  };
  const src = "let PLAN, RAW, FITNESS, CLASS, MASTERS, XWEEK = {}, RACE_DRAFT = null, SHEET_CTX_ = null;\n" +
    "let CURRENT_WEEK = 0, TODAY_DOW = 0, TODAY_IN_PLAN = false;\n" +
    CONSTS.map(constStmt).join("\n") + "\n" + FNS.map(fnBody).join("\n");
  const names = Object.keys(env);
  box.api = new Function(...names, src + "\nreturn {" + FNS.join(",") +
    ", plan: () => PLAN, raw: () => RAW, draft: () => RACE_DRAFT, setDraft: (d) => { RACE_DRAFT = d; }, RACE_FINDER };")(...names.map((n) => env[n]));
  box.launch = () => { box.api.recompute(); box.api.computeToday(); };
  box.launch();
  return box;
}
const raceWeek = (box: any) => box.api.raw().weeks.find((w: any) => w.secondaryRace && w.secondaryRace.role === "race");

/* ------------------------------------------------------------------------------------------------ */

test("BLOCKER: the pickers ARE the window — the engine's own, from tomorrow, and only distances this app knows", () => {
  const box = sandbox();
  const eng = RC.secondaryRaceWindow(box.api.raw().weeks, { distance: "half", raceDateIso: RACE } as any)!;
  const w = box.api.bRaceWindow();
  assert.ok(w, "no window on a fifteen-week half");
  assert.equal(w.toIso, eng.toIso, "the app's window does not end where the engine's does");
  assert.equal(w.fromIso, addDays(WED, 1) > eng.fromIso ? addDays(WED, 1) : eng.fromIso, "the window opens before tomorrow, or after the engine's");
  assert.deepEqual(w.distances, ["5k", "10k"], "a half's B-race is offered something other than a 5K or a 10K (a mile, which nothing here knows)");
  // R3: the sheet opens on the race list; "Add it yourself" is the distance and the date, as the sheet always asked.
  box.api.openRaceSheet();
  assert.equal(box.api.draft(), null, "a new race opens on a draft, not on the race list");
  assert.ok(!/id="raceDate"/.test(box.els.sheetBody.innerHTML), "the race list is shown beside a date box");
  box.api.bRaceManual();
  const html = box.els.sheetBody.innerHTML;
  assert.match(html, new RegExp('id="raceDate" type="date" value="[0-9-]+" min="' + w.fromIso + '" max="' + w.toIso + '"'), "the date picker is not bounded by the window");
  assert.deepEqual([...html.matchAll(/data-racedist="([a-z0-9]+)"/g)].map((m) => m[1]), w.distances, "the distance buttons are not the window's");
  // The suggestion: six weeks before the goal race (PLAN.md's own example), the longest distance allowed.
  assert.deepEqual(box.api.draft(), { distance: "10k", dateIso: addDays(RACE, -42) });
  // A typed date past the end is held at the end, not refused.
  box.els.raceDate.value = addDays(w.toIso, 30); box.els.raceDate.onchange();
  assert.equal(box.api.draft().dateIso, w.toIso, "a date past the window was accepted");
  // A plan with nothing shorter than its goal says so, and offers nothing.
  const five = sandbox({ goal: "5k" });
  assert.equal(five.api.bRaceWindow(), null, "a 5K plan was offered a race shorter than a 5K");
  five.api.openRaceSheet();
  assert.match(five.els.sheetBody.innerHTML, /There is no room for another race in this plan/);
});

test("BLOCKER: the sheet says what it does, the plan then does exactly that — and Undo puts it all back", () => {
  const box = sandbox();
  const before = JSON.stringify(box.api.raw().weeks);
  box.api.openRaceSheet(); box.api.bRaceManual();
  const html = box.els.sheetBody.innerHTML;
  const d = box.api.draft();
  // The preview, in the runner's own weeks: which week is easier, by how much, and which holds the race.
  const m = html.match(/Week (\d+): easier, so you arrive fresh — ([0-9.]+) → ([0-9.]+) km/);
  assert.ok(m, "the sheet does not say which week gets easier, and by how much");
  const r = html.match(/Week (\d+): your 10K on ([^,]+), with one sharp session before it/);
  assert.ok(r, "the sheet does not say which week holds the race");
  assert.match(html, /stay exactly as they are/, "the sheet does not say the goal race is untouched");
  box.els.raceSave.onclick();
  assert.deepEqual(box.profile.bRace, d, "the race saved is not the one on the sheet");
  const ws = box.api.plan().weeks;
  const bw = ws.find((w: any) => w.index === Number(m[1]));
  assert.equal(bw.distanceKm.toFixed(1), m[3], "the easier week is not the distance the sheet quoted");
  assert.equal(raceWeek(box).index, Number(r[1]), "the race is not in the week the sheet named");
  assert.ok(raceWeek(box).sessions.some((s: any) => s.type === "race" && addDays(mondayOf(raceWeek(box).startDateIso), s.dayOfWeek) === d.dateIso),
    "the race is not on the day the sheet showed");
  assert.ok(box.toasts.some((t: string) => /Your 10K on .* is in your plan\./.test(t)), "the toast does not say what happened");
  assert.ok(box.calls.includes("save"), "the profile was not saved");
  // Undo: the plan as it was, and the profile with no race.
  box.undo();
  assert.equal(box.profile.bRace, null);
  assert.equal(JSON.stringify(box.api.raw().weeks), before, "Undo did not give back the plan as it was");
});

test("BLOCKER: Planned breaks lists the race with its Cancel — and says so when it no longer fits", () => {
  const box = sandbox();
  assert.ok(!/data-pbrace/.test(box.api.plannedBreaksHtml()), "a plan with no race lists one");
  box.api.openRaceSheet(); box.api.bRaceManual(); box.els.raceSave.onclick();
  const list = box.api.plannedBreaksHtml();
  assert.match(list, /10K race/, "the race is not listed under Planned breaks");
  assert.match(list, /the week before is easier/);
  assert.match(list, /data-pbrace="1"/, "the race has no Cancel");
  // Cancel: the plan's own weeks again, and Undo brings the race back.
  const placed = JSON.stringify(box.api.raw().weeks);
  box.api.cancelBRace();
  assert.equal(box.profile.bRace, null, "Cancel left the race in the profile");
  assert.ok(!raceWeek(box), "Cancel left the race in the plan");
  box.undo();
  assert.equal(JSON.stringify(box.api.raw().weeks), placed, "Undo of Cancel did not put the race back");
  // A race the plan no longer has room for — the goal race moved to two weeks after it — is said, not hidden.
  const late = sandbox({ bRace: { distance: "10k", dateIso: addDays(RACE, -42) } });
  late.profile.raceDate = addDays(RACE, -35); late.launch();
  assert.ok(!late.api.bRacePlaced(), "the fixture's race still fits");
  assert.match(late.api.plannedBreaksHtml(), /no longer fits your plan/, "a race outside the window is listed as if it were in the plan");
});

test("BLOCKER: a race session is read at its own distance — the warm-up and the fuelling for a 10K are a 10K's", () => {
  const box = sandbox();
  box.api.openRaceSheet(); box.api.bRaceManual(); box.els.raceSave.onclick();
  const all = box.api.raw().weeks.flatMap((w: any) => w.sessions);
  const races = all.filter((s: any) => s.type === "race");
  assert.equal(races.length, 2, "the plan does not hold two races");
  const keys = races.map((s: any) => box.api.raceKeyOf(s)).sort();
  assert.deepEqual(keys, ["10k", "half"], "a race session is not read at its own distance: " + keys);
  // Both readers ask raceKeyOf rather than the goal.
  assert.match(decomment(SRC), /raceDistance: sess\.type === "race" \? raceKeyOf\(sess\) : null/, "the warm-up reads the goal for every race");
  assert.match(decomment(SRC), /raceDistance: sess\.type === "race" \? raceKeyOf\(sess\) : profile\.goalDist/, "the fuelling reads the goal for every race");
});

test("BLOCKER: the race survives a profile edit, never follows an old plan, and is wired where it is shown", () => {
  // draftFromForm replaces the profile whole, so a field it leaves out is gone.
  assert.match(decomment(fnBody("draftFromForm")), /bRace: state\.screen !== "wizard" && profile\.bRace \? profile\.bRace : null,/);
  assert.match(decomment(fnBody("adoptProf")), /profile\.bRace = null;/, "a plan used again keeps the old plan's race");
  assert.match(constStmt("PLAN_PROF_FIELDS"), /"bRace"/, "the race does not travel with the plan's answers");
  // Both options objects carry it, so the summary and the prescription agree.
  const ap = decomment(fnBody("applyProfile"));
  assert.match(ap, /RC\.buildPlanSummary\(ath, goal, opts\)/); assert.match(ap, /RC\.generatePlan\(ath, goal, opts\)/);
  // The menu row reaches the sheet, Cancel reaches cancelBRace, and the plan list names the race week.
  assert.match(decomment(fnBody("manageAction")), /if \(id === "race"\) \{ openRaceSheet\(\); return; \}/);
  assert.match(decomment(SRC), /querySelectorAll\("\[data-pbrace\]"\)\.forEach\(\(b\) => \{ b\.onclick = \(\) => \{ closeSheet\(\); cancelBRace\(\); \}; \}\);/);
  assert.match(decomment(fnBody("weekSummaryRow")), /sr && sr\.role === "race" \? \(B_RACE_NAME\[sr\.distance\] \|\| "Race"\) \+ " race"/);
  // A week-move never puts a hard session on a B-race's eve (the goal race's rule, read off every race session).
  assert.match(decomment(fnBody("xwRefusal")), /x\.type === "race" && isoAdd\(PLAN\.weeks\[wi\]\.startIso, x\.dayOfWeek - 1\)/);
});

/* ── R3: Add a race gets the search (PLAN.md Track R, 2026-12-03) ─────────────────────────────────────────────────── */

const picks = (html: string) => [...html.matchAll(/data-rfpick="([^"]+)"/g)].map((m) => m[1]!);
const byDateName = (a: { date: string; name: string }, b: { date: string; name: string }) =>
  a.date < b.date ? -1 : a.date > b.date ? 1 : a.name.localeCompare(b.name);
const fitsIn = (w: any) => (r: { dist: string; date: string }) => w.distances.includes(r.dist) && r.date >= w.fromIso && r.date <= w.toIso;
/** The four states the sheet can draw: no room, the list, a race from the list, a race added by hand. */
function sheetStates() {
  const box = sandbox({ at: LIST });
  const out: Record<string, string> = {};
  box.api.openRaceSheet(); out.list = box.els.sheetBody.innerHTML;
  box.api.bRacePick(picks(out.list!)[0]!); out.chosen = box.els.sheetBody.innerHTML;
  box.api.bRaceManual(); out.manual = box.els.sheetBody.innerHTML;
  const five = sandbox({ goal: "5k", at: LIST });
  five.api.openRaceSheet(); out.none = five.els.sheetBody.innerHTML;
  return out;
}

test("BLOCKER: Add a race opens on the race list, limited to what fits — the list and the pickers ask the engine's one window", () => {
  const box = sandbox({ at: LIST });
  const w = box.api.bRaceWindow();
  const eng = RC.secondaryRaceWindow(box.api.raw().weeks, { distance: "half", raceDateIso: LIST.RACE } as any)!;
  assert.equal(w.toIso, eng.toIso, "the list's window does not end where the engine's does");
  assert.ok(w.fromIso <= LIST_P.date && LIST_P.date <= w.toIso, "the fixture's popular race is not inside the window");
  box.api.openRaceSheet();
  const html = box.els.sheetBody.innerHTML;
  // R2's ONE finder, in its sheet shape: the search, chips for the distances that fit, the list and the way out — and
  // never the MAIN race's hidden field, which a B-race is not.
  assert.match(html, /<div class="q rf-q rf-page" data-rfshape="b" data-rfb>/, "the sheet does not draw R2's finder in its Add a race shape");
  assert.match(html, /id="rfQ"/, "there is no search");
  assert.match(html, /data-rfmanual>Add it yourself</, "there is no way out for a race the list does not have");
  assert.ok(!/s_raceevent|data-rfchange|Your plan will be called/.test(html), "the sheet carries the MAIN race's field or wording");
  assert.deepEqual([...html.matchAll(/data-rfdist="([a-z0-9]*)"/g)].map((m) => m[1]), ["", ...w.distances], "the chips are not the window's distances");
  assert.ok(html.includes("between " + box.api.runDateLabelIso(w.fromIso) + " and " + box.api.runDateLabelIso(w.toIso)),
    "the sheet does not say which days fit");
  // The list: the popular races that fit, DERIVED here from the directory, not asked of searchRaces.
  const pop = RACE_DIRECTORY.filter((r) => r.popular === true && fitsIn(w)(r)).sort(byDateName);
  assert.ok(pop.length >= 1, "the fixture has no popular race that fits");
  assert.deepEqual(picks(html), pop.slice(0, 4).map((r) => r.id), "the list does not open on the popular races that fit, soonest first");
  assert.equal(/data-rfmore/.test(html), pop.length > 4, "Show more is wrong for " + pop.length + " popular races");
  box.api.RACE_FINDER.more = true;
  assert.deepEqual(picks(box.api.raceResultsHtml("", "", ["5k", "10k", "half", "marathon"])), pop.map((r) => r.id),
    "Show more does not bring every popular race that fits — or the list did not hand over to the sheet's own");
  // A window holding more popular races than the sheet opens on: four (so "Add it yourself" under them is on the sheet's
  // first screen), then Show more for the rest. The week is DERIVED: the first in the list whose window holds at least six.
  const crowded = RACE_DIRECTORY.filter((r) => r.popular === true && (r.dist === "5k" || r.dist === "10k")).map((r) => r.date).sort()
    .map((d) => datesFor(addDays(mondayOf(d), -14)))
    .find((at) => RACE_DIRECTORY.filter((r) => r.popular === true && (r.dist === "5k" || r.dist === "10k") && r.date > addDays(at.MONDAY, 14) && r.date < addDays(at.RACE, -35)).length >= 6);
  assert.ok(crowded, "the directory has no stretch with six popular 5Ks and 10Ks");
  const many = sandbox({ at: crowded });
  const mw = many.api.bRaceWindow();
  const manyPop = RACE_DIRECTORY.filter((r) => r.popular === true && fitsIn(mw)(r)).sort(byDateName);
  assert.ok(manyPop.length > 4, "the crowded fixture has only " + manyPop.length + " popular races that fit");
  many.api.openRaceSheet();
  assert.deepEqual(picks(many.els.sheetBody.innerHTML), manyPop.slice(0, 4).map((r) => r.id), "the sheet does not open on the first four popular races that fit");
  assert.match(many.els.sheetBody.innerHTML, /data-rfmore>Show more popular races</);
  // Each chip: its popular races that fit; with none, the races that fit at that distance, soonest first (never a blank box).
  for (const d of w.distances) {
    const popD = pop.filter((r) => r.dist === d);
    const want = popD.length ? popD : RACE_DIRECTORY.filter((r) => r.dist === d && fitsIn(w)(r)).sort(byDateName).slice(0, 8);
    const got = box.api.bRaceResultsHtml("", d, w);
    assert.deepEqual(picks(got), want.map((r) => r.id), "the " + d + " chip is not the window's " + d + "s");
    assert.match(got, popD.length ? /Popular races that fit/ : want.length ? /Races that fit your plan/ : /that fits your plan\. Tap/);
  }
  // ⚠️ NOTHING OUTSIDE THE WINDOW IS EVER A BUTTON: every race ahead, searched by its own name.
  const ahead = RACE_DIRECTORY.filter((r) => r.date > LIST.WED);
  for (const r of ahead) {
    const got = picks(box.api.bRaceResultsHtml(r.name, "", w));
    for (const id of got) assert.ok(fitsIn(w)(RACE_DIRECTORY.find((x) => x.id === id)!), id + " is offered and does not fit (searched: " + r.name + ")");
    if (fitsIn(w)(r)) assert.ok(got.includes(r.id), r.name + " fits and is not found by its own name");
  }
});

test("BLOCKER: a race that does not fit is greyed with its reason in plain words — never a button, and never one that fits", () => {
  const box = sandbox({ at: LIST });
  const w = box.api.bRaceWindow();
  const day = box.api.runDateLabelIso;
  const R = LIST.RACE;
  // Each rule, in the runner's words, on races made up for it (one per rule, at the window's own edges).
  const e = (dist: string, date: string) => ({ id: "x", name: "X", dist, date, city: "Y", region: "", country: "GB" });
  const why = (dist: string, date: string) => box.api.bRaceMisfit(e(dist, date), w);
  assert.equal(why("half", w.fromIso), "The same distance as your half marathon. A race inside your plan has to be shorter.");
  assert.equal(why("marathon", w.fromIso), "Longer than your half marathon. A race inside your plan has to be shorter.");
  assert.equal(why("10k", addDays(R, 1)), "After your half marathon.");
  assert.equal(why("10k", R), "The same day as your half marathon.");
  assert.equal(why("10k", addDays(w.toIso, 1)), "Too close to your half marathon: your taper starts after " + day(w.toIso) + ".");
  assert.equal(why("5k", addDays(w.fromIso, -1)), "Too soon for your plan. The first day that fits is " + day(w.fromIso) + ".");
  for (const d of w.distances) for (const iso of [w.fromIso, w.toIso]) assert.equal(why(d, iso), "", "a " + d + " on " + iso + " is inside the window and called a misfit");
  // In the list, the REAL directory: every race ahead searched by its own name. A greyed row is a <div>, carries the
  // reason worked out for THAT race, and is never one that fits.
  const byName = new Map(RACE_DIRECTORY.map((r) => [box.api.esc(r.name), r]));
  const kinds = new Set<string>();
  let rows = 0;
  for (const r of RACE_DIRECTORY.filter((x) => x.date > LIST.WED)) {
    const html = box.api.bRaceResultsHtml(r.name, "", w);
    assert.ok(!/<button[^>]*rf-no/.test(html), "a greyed race is a button");
    for (const m of html.matchAll(/<div class="rf-row rf-no">[\s\S]*?<span class="rf-name">([^<]*)<\/span>[\s\S]*?<span class="rf-why">([^<]*)<\/span><\/span><\/div>/g)) {
      const g = byName.get(m[1]!)!;
      assert.ok(g, "a greyed row names a race the directory does not have: " + m[1]);
      assert.ok(!fitsIn(w)(g), g.name + " fits and is greyed");
      assert.equal(m[2], box.api.esc(box.api.bRaceMisfit(g, w)), g.name + " is greyed with another race's reason");
      kinds.add(m[2]!.split(/[.:]/)[0]!);
      rows++;
    }
  }
  assert.ok(rows > 0, "no search ever greyed a race");
  for (const k of ["The same distance as your half marathon", "Longer than your half marathon", "After your half marathon"])
    assert.ok(kinds.has(k), "the real list never showed: " + k + " (shown: " + [...kinds].join(" / ") + ")");
  if (RACE_DIRECTORY.some((r) => w.distances.includes(r.dist) && r.date > w.toIso && r.date < R))
    assert.ok(kinds.has("Too close to your half marathon"), "a race in the taper was never greyed as one");
  // Only greyed matches: said, with the list's own way out still under it.
  const after = RACE_DIRECTORY.find((r) => w.distances.includes(r.dist) && r.date > R && !RACE_DIRECTORY.some((x) => x !== r && x.name === r.name))!;
  if (after) {
    const only = box.api.bRaceResultsHtml(after.name, "", w);
    if (!picks(only).length) assert.match(only, /No race that fits your plan matches/, "a search with only greyed races does not say none fits");
  }
  assert.match(box.api.bRaceResultsHtml("zzzz", "", w), /No race in our list matches <b>zzzz<\/b>\. Tap ‘Add it yourself’ below\./);
});

test("BLOCKER: a race from the list lands in the sheet, says what it does, and is saved with its name — which only the screen sees", () => {
  const box = sandbox({ at: LIST });
  const before = JSON.stringify(box.api.raw().weeks);
  box.api.openRaceSheet();
  const id = picks(box.els.sheetBody.innerHTML)[0]!;
  const R = RACE_DIRECTORY.find((r) => r.id === id)!;
  const name = box.api.esc(R.name);
  box.api.bRacePick(id);
  const html = box.els.sheetBody.innerHTML;
  // In place: the race's card, no date box (the day is the race's), Change race, and the preview naming it.
  assert.match(html, /class="rf-row rf-chosen"/);
  assert.ok(html.includes('<span class="rf-name">' + name + "</span>"), "the chosen race's card does not name it");
  assert.ok(!/id="raceDate"|data-racedist|data-rfpick|id="rfQ"/.test(html), "a race from the list is shown with a date box, chips or the list");
  assert.match(html, /id="raceFind">Change race</);
  const m = html.match(/Week (\d+): ([^<]+) on ([^,<]+), with one sharp session before it/);
  assert.ok(m && m[2] === name && m[3] === box.api.runDateLabelIso(R.date), "the preview does not name the race on its own day");
  assert.match(html, /id="raceSave">Add this race</);
  // A race that does not fit is never taken, even if asked for by id.
  const out = RACE_DIRECTORY.find((r) => !fitsIn(box.api.bRaceWindow())(r) && r.date > LIST.WED)!;
  const held = box.api.draft();
  box.api.bRacePick(out.id);
  assert.deepEqual(box.api.draft(), held, out.name + " does not fit and was taken");
  box.els.raceSave.onclick();
  assert.deepEqual(box.profile.bRace, { distance: R.dist, dateIso: R.date,
    event: { id: R.id, name: R.name, dist: R.dist, date: R.date, city: R.city, region: R.region || "", country: R.country } },
    "the race is not saved with its name beside its distance and day");
  assert.ok(box.toasts.includes(R.name + " is in your plan."), "the toast does not name the race");
  // ⚠️ THE ENGINE NEVER SEES THE NAME: the plan is the plan of the same distance and day with no name at all.
  const plain = box.api.applyProfile({ ...box.profile, bRace: { distance: R.dist, dateIso: R.date } });
  assert.equal(JSON.stringify(box.api.raw().weeks), JSON.stringify(plain.raw.weeks), "the race's name changed the plan");
  assert.ok(!JSON.stringify(box.api.raw()).includes(R.name) && !JSON.stringify(box.api.plan()).includes(R.name), "the race's name is inside the plan");
  // ⚠️ AND NO STORED TITLE IS RENAMED (a session's title is part of what marks it done): the name is shown on exactly one
  // session — the B-race, found by the engine's id rule — in the summary and in the prescription alike.
  for (const weeks of [box.api.plan().weeks, box.api.raw().weeks]) {
    const all = weeks.flatMap((w: any) => w.sessions);
    const shown = all.filter((s: any) => box.api.sessionTitleShown(s) === R.name);
    assert.equal(shown.length, 1, "the name is shown on " + shown.length + " sessions");
    assert.equal(shown[0].type, "race");
    assert.ok(all.every((s: any) => s === shown[0] || box.api.sessionTitleShown(s) === s.title), "another session is shown under a different title");
    assert.ok(!all.some((s: any) => s.title === R.name), "a session's stored title was renamed");
  }
  // Planned breaks and the menu row name it, with its distance beside its day.
  const pb = box.api.plannedBreaksHtml();
  assert.ok(pb.includes('<span class="pb-t">' + name + "</span>"), "Planned breaks does not name the race");
  assert.ok(pb.includes(({ "5k": "5K", "10k": "10K" } as Record<string, string>)[R.dist] + " · " + box.api.runDateLabelIso(R.date) + " · the week before is easier"),
    "Planned breaks does not give the distance and the day");
  // Undo: no race, the plan as it was.
  box.undo();
  assert.equal(box.profile.bRace, null);
  assert.equal(JSON.stringify(box.api.raw().weeks), before, "Undo did not give back the plan as it was");
});

test("BLOCKER: the name is shown where the race is — the plan week, the calendar, the session, Today — and nothing stores it", () => {
  const sites: [string, RegExp][] = [
    ["weekDetail", /uiSessionRow\(\{ day: dn\.slice\(0, 3\)\.toUpperCase\(\), title: sessionTitleShown\(s\), meta: meta,/],
    ["calSessionRow", /<span class="cal-t">' \+ esc\(sessionTitleShown\(s\)\) \+ '<\/span>/],
    ["sessionSheetHtml", /<div class="sd-title">' \+ esc\(sessionTitleShown\(sess\)\) \+ '<\/div>/],
    ["heroWorkout", /<div class="hw-title">' \+ esc\(sessionTitleShown\(s\)\) \+ '<\/div>/],
    ["viewToday", /title: sessionTitleShown\(nxt\.sess\),/],
  ];
  for (const [f, re] of sites) assert.match(decomment(fnBody(f)), re, f + " does not show a named race by its name");
  // ⚠️ DISPLAY ONLY: what marks a session done is still its own title, and nothing writes the shown title back.
  assert.match(fnBody("doneKey"), /return wIdx \+ "\|" \+ s\.day \+ "\|" \+ s\.title;/, "doneKey no longer reads the stored title");
  assert.ok(!/\.title\s*=\s*sessionTitleShown/.test(decomment(SRC)), "a shown title is written back into a session");
  // The engine is sent the distance and the day, and nothing else of the B-race.
  assert.match(decomment(fnBody("applyProfile")), /\{ secondaryRace: \{ distance: pf\.bRace\.distance, dateIso: pf\.bRace\.dateIso \} \}/);
});

test("BLOCKER: Add it yourself is the old form, the list is one tap back, and a saved race opens as it was saved", () => {
  const box = sandbox({ at: LIST });
  const w = box.api.bRaceWindow();
  box.api.openRaceSheet();
  box.api.bRaceManual();
  let html = box.els.sheetBody.innerHTML;
  assert.match(html, new RegExp('id="raceDate" type="date" value="[0-9-]+" min="' + w.fromIso + '" max="' + w.toIso + '"'), "the form's date is not the window's");
  assert.deepEqual([...html.matchAll(/data-racedist="([a-z0-9]+)"/g)].map((m) => m[1]), w.distances);
  assert.match(html, /What this does to your plan/, "the preview went");
  assert.match(html, /Week \d+: your 10K on [^,]+, with one sharp session before it/, "a race added by hand is not 'your 10K'");
  assert.match(html, /id="raceFind">Find it in the list</);
  // Back to the list, with nothing chosen.
  box.els.raceFind.onclick();
  assert.equal(box.api.draft(), null);
  assert.match(box.els.sheetBody.innerHTML, /id="rfQ"/, "Find it in the list does not show the list");
  // A race added by hand is saved with NO name, and reopens on its own form.
  box.api.bRaceManual(); box.els.raceSave.onclick();
  assert.deepEqual(Object.keys(box.profile.bRace).sort(), ["dateIso", "distance"], "a race added by hand was given a name");
  box.api.openRaceSheet();
  html = box.els.sheetBody.innerHTML;
  assert.match(html, /<div class="eyebrow">Your race<\/div>/);
  assert.match(html, new RegExp('id="raceDate" type="date" value="' + box.profile.bRace.dateIso + '"'), "a race added by hand does not reopen on its own day");
  assert.match(box.api.plannedBreaksHtml(), /<span class="pb-t">10K race<\/span>/, "a race added by hand is not '10K race' under Planned breaks");
  // A race from the list reopens on its card, with Save.
  const named = sandbox({ at: LIST });
  named.api.openRaceSheet();
  const id = picks(named.els.sheetBody.innerHTML)[0]!;
  named.api.bRacePick(id); named.els.raceSave.onclick();
  named.api.openRaceSheet();
  html = named.els.sheetBody.innerHTML;
  assert.match(html, /class="rf-row rf-chosen"/, "a race from the list does not reopen on its card");
  assert.match(html, /id="raceSave">Save</);
  // ...and a name that no longer matches its race's day or distance is not shown (the B-race is then the distance only).
  named.profile.bRace = { ...named.profile.bRace, dateIso: addDays(named.profile.bRace.dateIso, -1) };
  assert.equal(named.api.bRaceEvent(named.profile.bRace), null, "a name is shown on a day that is not its race's");
});

test("BLOCKER: every button any state of the sheet draws is wired", () => {
  const states = sheetStates();
  const wire = decomment(fnBody("wireRaceSheet"));
  for (const [k, html] of Object.entries(states)) {
    for (const m of html.matchAll(/<button[^>]*\sid="([A-Za-z]+)"/g))
      assert.ok(wire.includes('$("' + m[1] + '")'), k + ": #" + m[1] + " is drawn and wireRaceSheet does not wire it");
    // The list's own buttons are wireRaceFinder's, delegated (test/race-page.test.ts drives them).
    for (const m of html.matchAll(/<button[^>]*\sdata-([a-z]+)[=> ]/g))
      assert.ok(m[1] === "racedist" ? wire.includes('querySelectorAll("[data-racedist]")') : /^rf/.test(m[1]!), k + ": data-" + m[1] + " has no listener");
  }
  for (const id of ["raceCancel", "raceSave", "raceFind", "raceDate"]) assert.ok(Object.values(states).some((h) => h.includes('id="' + id + '"')), "#" + id + " is never drawn");
});

/* ── a named race survives a profile edit: the REAL draftFromForm (as test/preference-dials-app.test.ts runs it) ─── */

const FORM_FNS = ["isoAdd", "dmon", "runDateLabelIso", "esc", "applyProfile", "fitnessAsOfFor", "fitSigOf", "planStartIso", "blockStartIso", "holdBeforeStart",
  "firstShownWeek", "returnKind", "adoptPlan", "recompute", "normalizeWeekStarts", "computeToday", "planDefaultWeek",
  "profileImpact", "reentryKm", "loadAdjust", "legacySid", "sidKeys", "seg", "wizFieldVal", "draftFromForm", "raceEventFor", "raceEventOf",
  "wizAmbitionOf", "wizIntakeOf", "formStartIso", "isBeginnerStatus", "goalsForAge", "currentAgeAnswer", "derivedGoalS", "longMaxKept",
  "experienceFor", "resolvedStatus", "trainingYearsFor", "typeCeilingFor", "longMaxRange", "bRaceEvent", "bRaceWindow"];
const FORM_CONSTS = ["MONTHS", "MON_SHORT", "ADJ_QUALITY", "PRIMARY_TYPES", "B_RACE_NAME", "B_RACE_IN_A_SENTENCE", "ADJUST_KEY",
  "SKIP_KEEP_DAYS", "GROWTH_OPTS", "HARD_OPTS", "LONG_RANGE_MEMO", "GOAL_BY_STATUS", "SETUP_TOPICS", "PLAN_PROF_FIELDS", "DIST_M", "RACE_LABEL"];

test("BLOCKER: a named B-race survives a profile edit — the real draftFromForm keeps it whole, the plan keeps its day, and a new plan drops it", () => {
  // The race: the first popular race that fits the fixture's plan, from the sheet itself.
  const s = sandbox({ at: LIST });
  s.api.openRaceSheet();
  const R = RACE_DIRECTORY.find((r) => r.id === picks(s.els.sheetBody.innerHTML)[0])!;
  s.api.bRacePick(R.id); s.els.raceSave.onclick();
  const named = JSON.parse(JSON.stringify(s.profile.bRace));
  assert.ok(named.event && named.event.name === R.name, "the fixture's race has no name");

  const els: Record<string, any> = {};
  const profile: Record<string, any> = { status: "regular", goalDist: "half", targetS: 6300, targetSet: true, raceDate: LIST.RACE,
    startDateIso: LIST.START, longRunDay: 6, recentTimeS: 1500, noRecent: false, twoKmS: 0, daysPerWeek: 5, volKm: 40, strength: false,
    returning: "", age: 40, bRace: named, personalized: true, fitSrc: "recent", recentDistM: 5000, easyPaceS: 0, autoPace: false };
  const draft: Record<string, any> = { status: "regular", days: "5", __f: {} };
  const state: Record<string, any> = { dayOverride: {}, done: {}, planWeek: 1, selWeek: 0, selDay: 0, screen: "setup" };
  const store: Record<string, string> = {};
  const env: Record<string, unknown> = {
    RC, profile, draft, state, todayIso: () => LIST.WED, console: { warn: () => {}, log: () => {} }, $: (id: string) => els[id] ?? null,
    document: { querySelectorAll: () => [] },
    localStorage: { getItem: (k: string) => (k in store ? store[k]! : null), setItem: (k: string, v: string) => { store[k] = String(v); }, removeItem: (k: string) => { delete store[k]; } },
    strengthPrefsOf: () => null, progActive: () => false, todayTicks: () => [], restoreTicks: () => {}, seedDone: () => {},
    saveProfileStore: () => {}, saveDayOverride: () => {}, closeSheet: () => {}, render: () => {},
    strMinVal: () => 30, strLevelVal: () => "beginner", strGoalVal: () => "general", kitFromField: () => [], kitToField: () => "-", strengthKitOf: () => [],
  };
  const src = "let PLAN, RAW, FITNESS, CLASS, MASTERS, XWEEK = {}, RACE_DRAFT = null;\nlet CURRENT_WEEK = 0, TODAY_DOW = 0, TODAY_IN_PLAN = false;\n" +
    FORM_CONSTS.map(constStmt).join("\n") + "\n" + FORM_FNS.map(fnBody).join("\n");
  const names = Object.keys(env);
  const api = new Function(...names, src + "\nreturn {" + FORM_FNS.join(",") + ", raw: () => RAW };")(...names.map((n) => env[n]));
  api.recompute();
  // The form as a runner's Training rhythm edit leaves it: the goal untouched, a new long-run day.
  const f: Record<string, string> = { s_rectime: "25:00", s_dist: "half", s_target: "1:45:00", s_date: LIST.RACE, s_longday: "5",
    s_startdate: LIST.START, s_volume: "40", s_age: "40", s_name: "", s_sex: "", s_2km: "", s_strkit: "-" };
  for (const [k, v] of Object.entries(f)) els[k] = { id: k, value: v, innerHTML: "", textContent: "", style: { display: "" } };
  const pf = api.draftFromForm();
  assert.deepEqual(pf.bRace, named, "a profile edit dropped the race's name, or the race");
  assert.equal(pf.longRunDay, 5, "the fixture's edit did not reach the profile");
  const out = api.applyProfile(pf);
  const rw = out.raw.weeks.find((w: any) => w.secondaryRace && w.secondaryRace.role === "race");
  assert.ok(rw && rw.secondaryRace.dateIso === R.date, "after the edit the race is not in the plan on its own day");
  assert.equal(api.bRaceEvent(pf.bRace).name, R.name);
  // A plan used again is a new plan, and never inherits the old plan's race (adoptProf), nor does plan setup.
  state.screen = "wizard";
  assert.equal(api.draftFromForm().bRace, null, "plan setup inherited the old plan's race");
});
