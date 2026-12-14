import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { openBrowser, type Session } from "./share-export-harness.ts";

/**
 * R9b — WHICH DAYS CAN YOU RUN? (PLAN.md Track R, 2026-12-14). Plan setup's own page for the days the runner can run.
 *
 * In a real browser, on the real build at 375 x 812:
 *   1. the page comes straight after the runs a week; seven tick rows (44 px targets), several on at once, by real taps;
 *   2. "Pick at least N", N = the runs a week the engine reads from the answer — and a 12–17 runner's limit caps it
 *      (3 a week to age 14, even when a stale answer says more);
 *   3. it cannot be left with too few days, or with the long-run day unticked; the long-run chips are the ticked days only;
 *   4. "What this means" is the engine's own layout for the ticks (RC.availableDaysVerdict);
 *   5. end to end: the ticks and the long-run day are SAVED, the read-back names the days, and every run of the saved plan
 *      but a race is on a ticked day; the schedule page no longer asks the long-run day.
 */
const PAGE = readFileSync(new URL("../web/app.html", import.meta.url));
let server: Server, s: Session, ORIGIN = "";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const ev = (expr: string) => s.ev(expr, true);
async function waitFor(cond: string, ms: number, what: string): Promise<void> {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await ev("(() => { try { return !!(" + cond + "); } catch (e) { return false; } })()")) return;
    await sleep(80);
  }
  assert.fail("waited " + ms + " ms for " + what);
}
const go = async (path: string) => {
  await s.ev("location.href = " + JSON.stringify(ORIGIN + path));
  await waitFor("location.href === " + JSON.stringify(ORIGIN + path) + " && document.readyState === 'complete'", 20000, "the page " + path);
};
const SHEET_UP = "document.getElementById('sheetOv') && document.getElementById('sheetOv').classList.contains('on')";
const PLAN_NOW = "JSON.stringify([profile.goalDist, profile.raceDate, profile.startDateIso, PLAN.weeks.length])";

/**
 * Plan setup opened with a regular adult's answers — a half marathon on a date typed by hand, 26 weeks out — on the page
 * named. Each answer goes where the page's own controls put it (the draft and its captured fields).
 */
const openAt = (step: string) => ev("(() => { closeSheet(); startWizard();" +
  " Object.assign(draft, { status: 'regular', canrun: '30', runswk: '3-4', years: '1-3', amb: 'half', ambwhen: '1y', returning: '0'," +
  "   fitsrc: 'recent', recdist: '5k', goalkind: 'race', raceManual: '1', days: '4', strength: '0', wizRemind: '0' });" +
  " draft.__f = { s_age: '34', s_rectime: '25:30', s_volume: '25', s_dist: 'half', s_target: '1:55:00'," +
  "   s_date: isoAdd(todayIso(), 26 * 7).toISOString().slice(0, 10) };" +
  " wizApplyDreamSuggestion(); draft.goalkind = 'race';" +
  " const ids = wizStepIds(); const i = ids.indexOf(" + JSON.stringify(step) + "); if (i < 0) return 'no ' + ids.join(',');" +
  " state.wizStep = i; render(); return ids[state.wizStep]; })()");
const stepNow = () => ev("wizStepIds()[state.wizStep]") as Promise<string>;

before(async () => {
  server = createServer((req, res) => {
    const path = (req.url || "/").split("?")[0];
    if (path === "/") { res.writeHead(200, { "content-type": "text/html; charset=utf-8" }); res.end(PAGE); return; }
    if (path === "/seed") { res.writeHead(200, { "content-type": "text/html; charset=utf-8" }); res.end("<!doctype html><title>seed</title>"); return; }
    res.writeHead(404); res.end();
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", () => r()));
  ORIGIN = "http://127.0.0.1:" + (server.address() as AddressInfo).port;
  const path = "../tools/screen-shots.mjs";
  const profileSeed = (await import(path)).profileSeed as (over?: object) => string;
  s = await openBrowser();
  await s.metrics(375, 812, 2);
  await s.cdp("Emulation.setTimezoneOverride", { timezoneId: "Europe/London" });
  await s.cdp("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
  await go("/?v=1");
  await waitFor("typeof tourDefs === 'function'", 15000, "the app to start");
  const tours = await ev("Object.keys(tourDefs())") as string[];
  await go("/seed");
  await ev("(() => { localStorage.clear(); const m = {}; " + JSON.stringify(tours) + ".forEach((k) => { m[k] = '2026-01-01'; });" +
    " localStorage.setItem('interun_tour_seen_v1', JSON.stringify(m)); localStorage.setItem('interun_guide_seen', '1'); return 1; })()");
  await ev(profileSeed({ daysPerWeek: 5, volKm: 40 }));
  await go("/?v=2");
  await waitFor("typeof viewWizard === 'function' && !document.getElementById('splash')", 15000, "the app to start on the seeded runner");
  await ev("(() => { const w = document.getElementById('welcomeback'); if (w) w.click(); return 1; })()");
  await waitFor("!document.getElementById('welcomeback')", 8000, "the welcome-back to leave");
});
after(() => { try { s && s.close(); } catch (e) {} try { server && server.close(); } catch (e) {} });


const tapDay = async (d: number) => {
  const was = await ev("document.querySelector('[data-wizavail=\"" + d + "\"]').getAttribute('aria-pressed')");
  await ev("document.querySelector('[data-wizavail=\"" + d + "\"]').click(); 1");
  await waitFor("document.querySelector('[data-wizavail=\"" + d + "\"]').getAttribute('aria-pressed') !== " + JSON.stringify(was), 3000, "day " + d + " to change");
};
const tryNext = async () => {
  const at = await stepNow();
  await ev("document.getElementById('wizNext').click(); 1");
  await waitFor("wizStepIds()[state.wizStep] !== " + JSON.stringify(at) + " || state.wizErr", 3000, "Continue from " + at);
  return { at: await stepNow(), err: await ev("state.wizErr") as string | null };
};

test("BLOCKER: the days page — after the runs a week, seven rows ticked by real taps, Pick at least N", async () => {
  assert.equal(await openAt("days"), "days");
  const ids = await ev("wizStepIds()") as string[];
  assert.equal(ids.indexOf("days"), ids.indexOf("plan") + 1, "the days page is not straight after the runs a week");
  assert.equal(await ev("document.querySelector('#view .wz-title').textContent"), "Which days can you run?");
  const rows = await ev("[...document.querySelectorAll('#view [data-wizavail]')].map((b) => { const r = b.getBoundingClientRect(); return [b.textContent, Math.round(r.height), b.getAttribute('aria-pressed')]; })") as Array<[string, number, string]>;
  assert.deepEqual(rows.map((r) => r[0]), ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]);
  for (const r of rows) { assert.ok(r[1] >= 44, r[0] + " is " + r[1] + " px tall"); assert.equal(r[2], "false", r[0] + " starts ticked on a first plan"); }
  // N is the engine's reading of the runs-a-week answer (4 here), shown in words.
  const need = await ev("dayAnswerOf(draftFromForm())") as number;
  assert.equal(need, 4);
  assert.match(await ev("document.getElementById('wizDaysCount').textContent") as string, /^Pick at least 4 days · 0 picked$/);
  await tapDay(1); await tapDay(3);
  assert.deepEqual(await ev("draft.availDays"), [1, 3], "the taps are not the draft's answer");
  assert.match(await ev("document.getElementById('wizDaysCount').textContent") as string, /2 picked$/);
  await tapDay(1);
  assert.deepEqual(await ev("draft.availDays"), [3], "a second tap does not untick");
  assert.deepEqual(await ev("[...document.querySelectorAll('#view *')].filter((e) => e.getBoundingClientRect().right > 376).length"), 0, "something is wider than 375");
});

test("BLOCKER: it cannot be left with too few days, or the long run on a day not ticked; the chips are the ticked days", async () => {
  assert.equal(await openAt("days"), "days");
  assert.equal(await ev("document.querySelectorAll('#view [data-wizlong]').length"), 0, "long-run chips with nothing ticked");
  for (const d of [0, 2, 4]) await tapDay(d);
  let r = await tryNext();
  assert.equal(r.at, "days", "three days passed for a four-run plan");
  assert.match(String(r.err), /Tick at least 4 days/);
  await tapDay(5);
  // Mon, Wed, Fri, Sat — the stored long-run day (Sunday) is not among them, so no chip is lit and Continue refuses.
  assert.deepEqual(await ev("[...document.querySelectorAll('#view [data-wizlong]')].map((b) => b.textContent)"), ["Mon", "Wed", "Fri", "Sat"], "the chips are not the ticked days");
  assert.equal(await ev("document.querySelectorAll('#view [data-wizlong].on').length"), 0, "a chip is lit for an unticked long-run day");
  r = await tryNext();
  assert.equal(r.at, "days", "Continue passed with the long run on an unticked day");
  assert.match(String(r.err), /long run/);
  assert.equal(await ev("(() => { const b = document.querySelector('#view [data-wizlong=\"5\"]'); const x = b.getBoundingClientRect(); return Math.round(x.height) >= 44; })()"), true, "a long-run chip is under 44 px");
  await ev("document.querySelector('#view [data-wizlong=\"5\"]').click(); 1");
  await waitFor("document.querySelector('#view [data-wizlong=\"5\"].on')", 3000, "Saturday to light");
  assert.equal(await ev("draftFromForm().longRunDay"), 5, "the chip is not the long-run day the save reads");
  // What this means: the engine's own layout for these ticks, word for word.
  const want = await ev("(() => { const v = RC.availableDaysVerdict({ availableDays: [0, 2, 4, 5], longRunDay: 5 }, 4, false); return [v.layout.long].concat(v.layout.quality, v.layout.easy).sort().map((d) => DAY_NAMES_FULL[d]); })()") as string[];
  const means = await ev("document.querySelector('#view .wz-means-b').textContent") as string;
  assert.ok(means.startsWith("Most weeks you’ll run on " + want.slice(0, -1).join(", ") + " and " + want[want.length - 1] + ", with your long run on Saturday."), "the means line is not the engine's layout: " + means);
  // Unticking the long-run day takes its chip away and blocks Continue again.
  await tapDay(5);
  assert.equal(await ev("!!document.querySelector('#view [data-wizlong=\"5\"]')"), false, "an unticked day still has a chip");
  r = await tryNext();
  assert.equal(r.at, "days");
  await tapDay(6);
  await ev("document.querySelector('#view [data-wizlong=\"6\"]').click(); 1");
  r = await tryNext();
  assert.equal(r.err, null, "four days and a ticked long-run day did not pass");
  assert.equal(r.at, "strength");
});

test("BLOCKER: the previews are keyed on the ticks, and What this means is the engine's layout when more days are ticked than run", async () => {
  assert.equal(await openAt("days"), "days");
  const k0 = await ev("wizMemoKey()");
  for (const d of [0, 1, 2, 3, 4, 6]) await tapDay(d);
  assert.notEqual(await ev("wizMemoKey()"), k0, "the preview's memo key ignores the ticks, so a stale week could show");
  // Six days ticked for four runs: the plan uses the four the engine's layout picks, and the page says which.
  const want = await ev("(() => { const v = RC.availableDaysVerdict({ availableDays: [0, 1, 2, 3, 4, 6], longRunDay: 6 }, 4, false); return [v.layout.long].concat(v.layout.quality, v.layout.easy).sort().map((d) => DAY_NAMES_FULL[d]); })()") as string[];
  assert.equal(want.length, 4);
  const means = await ev("document.querySelector('#view .wz-means-b').textContent") as string;
  assert.ok(means.startsWith("Most weeks you’ll run on " + want.slice(0, -1).join(", ") + " and " + want[want.length - 1] + ", with your long run on Sunday."), "the means line is not the engine's layout: " + means);
  assert.ok(means.includes("You ticked 6 days; your plan uses the 4 that space your runs best."), "the means line does not say only some ticked days are used");
});

test("BLOCKER: a 12–17 runner's limit sets N — 3 a week at 14, whatever a stale answer says", async () => {
  assert.equal(await ev("RC.youthLimitsFor(14).maxRunDays"), 3, "the engine's limit at 14 is no longer 3");
  assert.equal(await openAt("days"), "days");
  await ev("(() => { draft.__f.s_age = '14'; draft.days = '5'; WIZ_MEMO = {}; state.wizStep = wizStepIds().indexOf('days'); render(); return 1; })()");
  assert.equal(await stepNow(), "days");
  assert.equal(await ev("wizDaysNeeded()"), 3, "a 14-year-old is asked for more than 3 days");
  assert.match(await ev("document.getElementById('wizDaysCount').textContent") as string, /^Pick at least 3 days/);
  for (const d of [1, 3]) await tapDay(d);
  let r = await tryNext();
  assert.equal(r.at, "days", "two days passed at 14");
  await tapDay(6);
  r = await tryNext();
  assert.equal(r.err, null, "three days did not pass at 14");
});

test("BLOCKER: end to end — the ticks and long-run day are saved, read back by name, and every run but a race keeps to them", async () => {
  assert.equal(await openAt("days"), "days");
  for (const d of [0, 1, 3, 5]) await tapDay(d);
  await ev("document.querySelector('#view [data-wizlong=\"5\"]').click(); 1");
  await waitFor("document.querySelector('#view [data-wizlong=\"5\"].on')", 3000, "Saturday to light");
  for (const want of ["strength", "schedule", "start", "tuned", "summary"]) {
    const r = await tryNext();
    assert.equal(r.err, null, "Continue stopped: " + r.err);
    assert.equal(r.at, want);
    if (want === "schedule") assert.equal(await ev("!!document.getElementById('s_longday')"), false, "the schedule page still asks the long-run day");
  }
  const said = await ev("[...document.querySelectorAll('#view .wz-rb li')].map((x) => x.textContent).join(' | ')") as string;
  assert.ok(said.includes("The days you can run: Monday, Tuesday, Thursday and Saturday."), "the read-back does not name the days");
  assert.equal(await ev("(document.querySelector('#view .wz-rb li[data-rb=\"availDays\"]') || {}).textContent"), "The days you can run: Monday, Tuesday, Thursday and Saturday.", "the days sentence is not keyed on the stored answer");
  assert.ok(said.includes("with your long run on Saturday"), "the read-back does not name the long-run day");
  await ev("document.getElementById('wizNext').click(); 1");
  await waitFor("state.screen !== 'wizard' && profile.personalized === true", 8000, "the plan to start");
  assert.deepEqual(await ev("profile.availDays"), [0, 1, 3, 5], "the ticks were not saved");
  assert.equal(await ev("profile.longRunDay"), 5, "the long-run day was not saved");
  const off = await ev(`(() => { const RUN = new Set(['easy', 'long', 'recovery', 'threshold', 'vo2', 'strides', 'race-specific']); let runs = 0; const bad = [];
    RAW.weeks.forEach((w) => w.sessions.forEach((s) => { if (!RUN.has(s.type)) return; runs++; if ([0, 1, 3, 5].indexOf(s.dayOfWeek) < 0) bad.push(w.weekIndex + ':' + s.type + '@' + s.dayOfWeek); }));
    return { runs, bad }; })()`) as { runs: number; bad: string[] };
  assert.ok(off.runs > 30, "the saved plan has too few runs to mean anything (" + off.runs + ")");
  assert.deepEqual(off.bad, [], "runs on unticked days");
  await waitFor("document.getElementById('pmGo')", 4000, "Your plan is ready");
  await ev("document.getElementById('pmGo').click(); 1");
  await ev("(() => { try { closeExtras(); } catch (e) {} return 1; })()");
});
