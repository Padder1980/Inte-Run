import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { openBrowser, type Session } from "./share-export-harness.ts";
import { racePlanName } from "../src/plan/races.ts";
import { RACE_DIRECTORY, RACE_DIRECTORY_AS_OF } from "../src/plan/race-directory.ts";

/**
 * R2 — FIND YOUR RACE, IN A REAL BROWSER AT PHONE WIDTH (PLAN.md Track R, 2026-12-03).
 *
 * test/race-page.test.ts holds each piece. This file walks the page the way a runner does — the real build, real
 * taps, 375 x 812 — because "looks live, does nothing" is this project's most repeated defect and no lifted function
 * can show it: popular races → a tap → the confirm sheet → Train for this race → the goal page with the race on it →
 * Start my plan → a plan named after the race. And it measures what PLAN.md asks of every step: it fits 375 wide.
 *
 * ⚠️ THE CLOCK IS FROZEN two days after the day the race list was checked, so the list on screen is the same list on
 * any day this runs; and THE RACE IS DERIVED from the directory (the first popular half marathon at least 20 weeks
 * off), so a refreshed list does not leave this file training for a race that has gone.
 * ⚠️ A NEW RUNNER, ON AN EMPTY STORE, in a throwaway browser profile on a port the system picks (openBrowser).
 */
const PAGE = readFileSync(new URL("../web/app.html", import.meta.url));
const addDays = (iso: string, n: number) => new Date(Date.parse(iso + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10);
const TODAY = addDays(RACE_DIRECTORY_AS_OF, 2);
const RACE = RACE_DIRECTORY.filter((r) => r.popular && r.dist === "half" && r.country === "GB" && r.date >= addDays(TODAY, 140))[0]!;
const OTHER = RACE_DIRECTORY.filter((r) => r.popular && r.dist === "10k" && r.date >= addDays(TODAY, 140))[0]!;
assert.ok(RACE && OTHER, "the directory has no popular half marathon and 10K twenty weeks after it was checked — refresh it, or restate this file");

const CLOCK = `(() => {
  const RealDate = Date;
  const OFFSET = new RealDate(${JSON.stringify(TODAY)} + "T07:10:00").getTime() - RealDate.now();
  function FakeDate(...a) {
    if (!new.target) return new RealDate(RealDate.now() + OFFSET).toString();
    return a.length ? new RealDate(...a) : new RealDate(RealDate.now() + OFFSET);
  }
  FakeDate.prototype = RealDate.prototype;
  FakeDate.now = () => RealDate.now() + OFFSET;
  FakeDate.UTC = RealDate.UTC;
  FakeDate.parse = RealDate.parse;
  globalThis.Date = FakeDate;
})();`;

let server: Server, s: Session, ORIGIN = "";
let wizardAt: (step: string, who?: string, extra?: string) => string;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const ev = (expr: string) => s.ev(expr, true);
async function waitFor(cond: string, ms: number, what: string): Promise<void> {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await ev("(() => { try { return !!(" + cond + "); } catch (e) { return false; } })()")) return;
    await sleep(80);
  }
  let where = "";
  try { where = JSON.stringify(await ev("(() => { try { return { screen: state.screen, step: state.screen === 'wizard' ? wizStepIds()[state.wizStep] : '', err: state.wizErr, sheet: !!(document.getElementById('sheetOv') && document.getElementById('sheetOv').classList.contains('on')), today: todayIso() }; } catch (e) { return String(e); } })()")); } catch (e) { where = String(e); }
  assert.fail("waited " + ms + " ms for " + what + " — " + where);
}
const go = async (path: string) => {
  await s.ev("location.href = " + JSON.stringify(ORIGIN + path));
  await waitFor("location.href === " + JSON.stringify(ORIGIN + path) + " && document.readyState === 'complete'", 20000, "the page " + path);
};
const step = () => ev("wizStepIds()[state.wizStep]");
const tap = (sel: string) => ev("(() => { const b = document.querySelector(" + JSON.stringify(sel) + "); if (!b) return false; b.click(); return true; })()");
const type = (q: string) => ev("(() => { const el = document.getElementById('rfQ'); el.value = " + JSON.stringify(q) + "; el.dispatchEvent(new Event('input', { bubbles: true })); return 1; })()");
/**
 * Does what is on screen fit the phone's width? The page, the wizard's own scroller and (when it is up) the sheet must
 * have nothing to scroll to sideways, and no row, card, button or field may reach past the screen's edge.
 */
const FITS = `(() => {
  const W = window.innerWidth, bad = [];
  const scroll = (el, name) => { if (el && el.scrollWidth > el.clientWidth + 1) bad.push(name + " scrolls sideways by " + (el.scrollWidth - el.clientWidth) + "px"); };
  scroll(document.documentElement, "the page");
  scroll(document.querySelector(".wz-step"), "the step");
  const up = document.getElementById("sheetOv") && document.getElementById("sheetOv").classList.contains("on");
  if (up) scroll(document.querySelector("#sheetOv .sheet"), "the sheet");
  const root = up ? document.getElementById("sheetBody") : document.querySelector(".wizard");
  if (root) root.querySelectorAll("button, input, select, .rf-row, .wz-opt, .wz-means, .rc-fact, .wz-plan").forEach((el) => {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && (r.right > W + 0.5 || r.left < -0.5)) bad.push((el.id || el.className || el.tagName) + " runs from " + Math.round(r.left) + " to " + Math.round(r.right) + " on a " + W + "px screen");
  });
  return bad;
})()`;

before(async () => {
  server = createServer((req, res) => {
    const path = (req.url || "/").split("?")[0];
    // The app is one file. Everything else 404s — sw.js too, so no service worker serves an old build.
    if (path === "/") { res.writeHead(200, { "content-type": "text/html; charset=utf-8" }); res.end(PAGE); return; }
    if (path === "/seed") { res.writeHead(200, { "content-type": "text/html; charset=utf-8" }); res.end("<!doctype html><title>seed</title>"); return; }
    res.writeHead(404); res.end();
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", () => r()));
  ORIGIN = "http://127.0.0.1:" + (server.address() as AddressInfo).port;
  const path = "../tools/screen-shots.mjs";
  wizardAt = (await import(path)).wizardAt;
  s = await openBrowser();
  await s.metrics(375, 812, 2);
  await s.cdp("Emulation.setTimezoneOverride", { timezoneId: "Europe/London" });
  await s.cdp("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
  await s.cdp("Page.enable");
  await s.cdp("Page.addScriptToEvaluateOnNewDocument", { source: CLOCK });
  // A first launch on an empty store, with the first-visit tours marked seen (their ids from the app itself).
  await go("/?v=1");
  await waitFor("typeof tourDefs === 'function'", 15000, "the app to start");
  const tours = await ev("Object.keys(tourDefs())") as string[];
  await go("/seed");
  await ev("(() => { localStorage.clear(); const m = {}; " + JSON.stringify(tours) + ".forEach((k) => { m[k] = '2026-01-01'; });" +
    " localStorage.setItem('interun_tour_seen_v1', JSON.stringify(m)); localStorage.setItem('interun_guide_seen', '1'); return 1; })()");
  await go("/?v=2");
  await waitFor("typeof wizStepIds === 'function' && !document.getElementById('splash') && document.getElementById('welcome') && document.getElementById('welcome').classList.contains('on')", 15000, "the first-run welcome");
  assert.equal(await ev("todayIso()"), TODAY, "the page's clock is not frozen on the day this test is written for");
  // The welcome's own button starts plan setup.
  assert.ok(await tap("#welcomeGo"), "the welcome has no button");
  await waitFor("state.screen === 'wizard' && !document.getElementById('welcome')", 5000, "plan setup to open");
});
after(() => { try { s && s.close(); } catch (e) {} try { server && server.close(); } catch (e) {} });

test("every step of plan setup fits a 375px screen — the two new pages included, for an adult's race, a plan with no race and a 13-year-old", async () => {
  const seen = new Set<string>();
  for (const [who, kind] of [["adult", "race"], ["adult", "norace"], ["youth13", ""]] as const) {
    await ev(wizardAt("you", who, kind ? "draft.goalkind = '" + kind + "'" : ""));
    const ids = await ev("wizStepIds()") as string[];
    if (who === "youth13") assert.ok(!ids.includes("aim") && ids.includes("race"), "a 13-year-old is asked what the plan is for, or has no race page: " + ids.join(","));
    else assert.equal(ids.includes("race"), kind === "race", "an adult's " + kind + " plan has the wrong pages: " + ids.join(","));
    for (let i = 0; i < ids.length; i++) {
      await ev("(() => { state.wizStep = " + i + "; state.wizErr = null; render(); return 1; })()");
      await sleep(60);
      const bad = await ev(FITS) as string[];
      assert.deepEqual(bad, [], who + (kind ? " (" + kind + ")" : "") + ", the " + ids[i] + " step does not fit 375 wide");
      seen.add(ids[i]!);
    }
  }
  for (const id of ["aim", "race", "goal"]) assert.ok(seen.has(id), "the walk never showed the " + id + " step");
});

test("BLOCKER: a new runner finds their race — popular races, a tap, the confirm sheet, Train for this race — and the plan is named after it", async () => {
  // What is this plan for? Two cards; a tap lights one and says what it means.
  await ev(wizardAt("aim", "adult", "delete draft.goalkind; render()"));
  assert.equal(await ev("document.querySelectorAll('.wz-opt.on').length"), 0, "a card is lit before the runner tapped one");
  await tap("#wizNext");
  assert.equal(await step(), "aim", "the aim page let the runner on without an answer");
  assert.equal(await ev("state.wizErr"), "Tap what this plan is for.");
  assert.ok(await tap('.wz-opts[data-set="goalkind"] [data-v="race"]'));
  await waitFor("document.querySelector('.wz-opt.on') && draft.goalkind === 'race'", 2000, "the race card to light");
  await tap("#wizNext");
  await waitFor("wizStepIds()[state.wizStep] === 'race'", 2000, "the race page");

  // The race page opens on the popular races: nothing typed, six rows, each a flagged race this runner may choose.
  assert.equal(await ev("document.getElementById('rfQ').value"), "");
  assert.equal(await ev("document.querySelector('#rfList .rf-h').textContent"), "Popular races");
  const first = await ev("[...document.querySelectorAll('#rfList [data-rfpick]')].map((b) => b.getAttribute('data-rfpick'))") as string[];
  assert.equal(first.length, 6);
  for (const id of first) assert.ok(RACE_DIRECTORY.find((r) => r.id === id && r.popular && r.date > TODAY), id + " is on the popular list and should not be");
  // The search's hint is not cut off: measured from the field's own font and width.
  const hint = await ev("(() => { const i = document.getElementById('rfQ'), cs = getComputedStyle(i), c = document.createElement('canvas').getContext('2d'); c.font = cs.font;" +
    // The box's own width less its borders and padding (a search field's clientWidth is not a dependable measure of it).
    " return { text: c.measureText(i.placeholder).width, room: i.getBoundingClientRect().width - parseFloat(cs.borderLeftWidth) - parseFloat(cs.borderRightWidth) - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) }; })()") as { text: number; room: number };
  assert.ok(hint.text <= hint.room, "the search hint is " + Math.round(hint.text) + "px wide in a field with room for " + Math.round(hint.room) + "px");
  // Next with nothing chosen does not move on, and says what to do.
  await tap("#wizNext");
  assert.equal(await step(), "race");
  assert.match(String(await ev("state.wizErr")), /^Tap your race to choose it — or ‘Add it yourself’/);

  // "Add it yourself" is the way out: the next page asks for the distance and the date, and has no search.
  assert.ok(await tap("[data-rfmanual]"), "the race page has no Add it yourself button");
  await waitFor("wizStepIds()[state.wizStep] === 'goal'", 2000, "the goal page after Add it yourself");
  assert.deepEqual(await ev("[!!document.getElementById('rfQ'), !!document.querySelector('.rf-chosen'), !!document.querySelector('.q.rf-hide'), !!document.getElementById('s_dist'), !!document.getElementById('s_date')]"),
    [false, false, false, true, true], "after Add it yourself the goal page is not the distance and date, without a search");
  await tap("#wizBack");
  await waitFor("wizStepIds()[state.wizStep] === 'race'", 2000, "Back to the race page");

  // Typing narrows the list without redrawing the page (the field under the finger is the same node).
  await ev("(() => { window.__rfq = document.getElementById('rfQ'); return 1; })()");
  await type(RACE.name);
  await waitFor("document.querySelector('#rfList [data-rfpick=" + JSON.stringify(RACE.id) + "]')", 3000, "the race to be found by its name");
  assert.ok(await ev("window.__rfq === document.getElementById('rfQ')"), "typing rebuilt the search field");
  await type("zzzz");
  await waitFor("/No race in our list matches/.test(document.getElementById('rfList').textContent)", 3000, "no match to say so");
  assert.match(String(await ev("document.getElementById('rfList').textContent")), /Tap ‘Add it yourself’ below\.$/);
  await type(RACE.name);
  await waitFor("document.querySelector('#rfList [data-rfpick=" + JSON.stringify(RACE.id) + "]')", 3000, "the race again");

  // A tap opens the confirm sheet and takes NOTHING yet.
  await tap('#rfList [data-rfpick="' + RACE.id + '"]');
  await waitFor("document.getElementById('sheetOv') && document.getElementById('sheetOv').classList.contains('on') && document.querySelector('#sheetBody [data-rfconfirm]')", 3000, "the confirm sheet");
  assert.equal(await ev("document.querySelector('#sheetBody .sheet-h').textContent"), RACE.name);
  assert.equal(await ev("document.querySelector('#sheetBody [data-rfconfirm]').textContent"), "Train for this race");
  assert.match(String(await ev("document.getElementById('sheetBody').innerText")), new RegExp("Your plan will be called " + racePlanName(RACE.name).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  assert.equal(await ev("wizRaceChosen()"), null, "the race was taken before it was confirmed");
  assert.deepEqual(await ev(FITS), [], "the confirm sheet does not fit 375 wide");
  // "Not this one" closes it and still nothing is taken.
  await tap("#sheetBody [data-rfcancel]");
  await waitFor("!document.getElementById('sheetOv').classList.contains('on')", 2000, "the sheet to close");
  assert.equal(await ev("wizRaceChosen()"), null);
  assert.equal(await step(), "race");

  // Train for this race: on to the goal page, with the race on it and its day not on offer.
  await tap('#rfList [data-rfpick="' + RACE.id + '"]');
  await waitFor("document.getElementById('sheetOv').classList.contains('on')", 3000, "the confirm sheet again");
  await tap("#sheetBody [data-rfconfirm]");
  await waitFor("wizStepIds()[state.wizStep] === 'goal' && document.querySelector('.rf-chosen')", 3000, "the goal page with the race on it");
  assert.ok(!(await ev("document.getElementById('sheetOv').classList.contains('on')")), "the sheet is still up");
  assert.equal(await ev("document.querySelector('.rf-chosen .rf-name').textContent"), RACE.name);
  assert.deepEqual(await ev("[document.getElementById('s_dist').value, document.getElementById('s_date').value, !!document.getElementById('rfQ'), !!document.getElementById('wizUseDate')]"),
    [RACE.dist, RACE.date, false, false], "the goal page does not hold the race's distance and date, or offers a search or another date");
  assert.equal(await ev("document.querySelectorAll('.q.rf-hide.rf-field').length"), 2, "the distance and the date are asked again under the chosen race");
  // The help was painted for THIS page: race day, and what the engine makes of the target already on the wheel.
  const info = String(await ev("document.getElementById('wizGoalInfo').innerText"));
  assert.match(info, /^Race day is /, "the goal page's help does not start from the race's own day: " + info);
  assert.match(info, /far enough ahead for the full road/, "this file picks a race twenty weeks off, and the road no longer fits — pick a later one: " + info);
  assert.ok(!/Set a target time and pick a date/.test(info), "the help asks for a target beside a wheel that already holds one");
  assert.deepEqual(await ev(FITS), [], "the goal page does not fit 375 wide with a race chosen");

  // Back shows the race as chosen (no second search to fill in); Next carries on.
  await tap("#wizBack");
  await waitFor("wizStepIds()[state.wizStep] === 'race' && document.querySelector('.rf-chosen')", 2000, "the race page with the race chosen");
  assert.ok(!(await ev("!!document.getElementById('rfQ')")), "a chosen race is shown beside a search");
  await tap("#wizNext");
  await waitFor("wizStepIds()[state.wizStep] === 'goal'", 2000, "the goal page again");

  // "Change race" on the goal page goes back to the list; the same race is confirmed again.
  await tap("[data-rfchange]");
  await waitFor("wizStepIds()[state.wizStep] === 'race' && document.getElementById('rfQ')", 2000, "Change race to go back to the race page");
  assert.equal(await ev("wizRaceChosen()"), null);
  await type(RACE.name);
  await waitFor("document.querySelector('#rfList [data-rfpick=" + JSON.stringify(RACE.id) + "]')", 3000, "the race a third time");
  await tap('#rfList [data-rfpick="' + RACE.id + '"]');
  await waitFor("document.getElementById('sheetOv').classList.contains('on')", 3000, "the confirm sheet a third time");
  await tap("#sheetBody [data-rfconfirm]");
  await waitFor("wizStepIds()[state.wizStep] === 'goal' && document.querySelector('.rf-chosen')", 3000, "the goal page");

  // Through the rest with Next, and Start my plan. (Reminders off: this is about the race.)
  await ev("(() => { draft.wizRemind = '0'; return 1; })()");
  // R8b: "Set for you" (tuned) sits between the start page and the summary.
  // R9b: "Which days can you run?" (days) follows the plan page; the walk ticks five days with real taps.
  for (const want of ["plan", "days", "strength", "schedule", "start", "tuned", "summary"]) {
    await tap("#wizNext");
    await waitFor("wizStepIds()[state.wizStep] === " + JSON.stringify(want), 5000, "the " + want + " step");
    if (want === "days") for (const d of [0, 1, 3, 5, 6]) {
      await tap('[data-wizavail="' + d + '"]');
      await waitFor("document.querySelector('[data-wizavail=\"" + d + "\"]').getAttribute('aria-pressed') === 'true'", 3000, "day " + d + " ticked");
    }
  }
  await tap("#wizNext");
  await waitFor("state.screen !== 'wizard' && profile.personalized === true", 8000, "the plan to start");
  // R8b: the plan moment ends on "Your plan is ready"; Go to Today closes it.
  await waitFor("document.getElementById('pmGo')", 4000, "Your plan is ready");
  await tap("#pmGo");
  const saved = await ev("({ name: profile.raceEvent && profile.raceEvent.name, id: profile.raceEvent && profile.raceEvent.id, date: profile.raceDate, dist: profile.goalDist, noRace: profile.noRace === true, called: planName({ at: '', prof: profile }) })") as Record<string, unknown>;
  assert.equal(saved.name, RACE.name, "the plan was not saved with the race");
  assert.equal(saved.id, RACE.id);
  assert.equal(saved.date, RACE.date, "the plan does not build to the race's own day");
  assert.equal(saved.dist, RACE.dist);
  assert.equal(saved.noRace, false);
  await tap('#nav [data-tab="plan"]');
  await waitFor("state.tab === 'plan' && document.querySelector('#view .plan-head')", 4000, "the Plan page");
  assert.ok(String(await ev("document.querySelector('#view .plan-head').innerText")).includes(racePlanName(RACE.name)), "the Plan page is not headed " + racePlanName(RACE.name));
});

test("the goal editor keeps its search in the card — three popular races, a pick lands at once (no confirm sheet), and closing without saving keeps the race", async () => {
  assert.equal(await ev("profile.raceEvent && profile.raceEvent.id"), RACE.id, "this test follows the one that starts the plan");
  await ev("(() => { try { closeTour(); } catch (e) {} openProfileEdit('goal'); return 1; })()");
  await waitFor("document.getElementById('sheetOv').classList.contains('on') && document.querySelector('#sheetBody .rf-chosen')", 4000, "the goal sheet with the race chosen");
  await tap("#sheetBody [data-rfchange]");
  await waitFor("document.querySelector('#sheetBody #rfQ') && document.querySelector('#sheetBody #rfList .rf-h')", 3000, "the finder in the goal card");
  assert.equal(await ev("document.querySelector('#sheetBody #rfList .rf-h').textContent"), "Popular races", "the goal editor opens on an empty list");
  assert.equal(await ev("document.querySelectorAll('#sheetBody #rfList [data-rfpick]').length"), 3);
  assert.ok(!(await ev("!!document.querySelector('#sheetBody [data-rfmanual]')")), "the goal editor has a button to a next page it does not have");
  // The chips stay on one line inside the card (they wrapped to two before R2 gave them their own rule).
  const tops = await ev("[...document.querySelectorAll('#sheetBody .rf-seg button')].map((b) => Math.round(b.getBoundingClientRect().top))") as number[];
  assert.ok(tops.length === 5 && new Set(tops).size === 1, "the distance chips wrap inside the goal card: " + tops.join(","));
  assert.deepEqual(await ev(`(() => { const W = window.innerWidth, bad = []; document.querySelectorAll("#sheetBody .rf-row, #sheetBody .rf-seg button, #sheetBody #rfQ").forEach((el) => { const r = el.getBoundingClientRect(); if (r.right > W + 0.5) bad.push(el.className); }); const sh = document.querySelector("#sheetOv .sheet"); if (sh.scrollWidth > sh.clientWidth + 1) bad.push("the sheet scrolls sideways"); return bad; })()`), []);
  // Show more brings the rest of the popular list, in place.
  await tap("#sheetBody [data-rfmore]");
  await waitFor("document.querySelectorAll('#sheetBody #rfList [data-rfpick]').length > 3", 2000, "Show more to bring more races");
  // A pick lands at once: the card shows it, and the goal sheet is still the sheet that is up.
  await ev("(() => { const el = document.querySelector('#sheetBody #rfQ'); el.value = " + JSON.stringify(OTHER.name) + "; el.dispatchEvent(new Event('input', { bubbles: true })); return 1; })()");
  await waitFor("document.querySelector('#sheetBody [data-rfpick=" + JSON.stringify(OTHER.id) + "]')", 3000, "the other race");
  await tap('#sheetBody [data-rfpick="' + OTHER.id + '"]');
  await waitFor("document.querySelector('#sheetBody .rf-chosen .rf-name') && document.querySelector('#sheetBody .rf-chosen .rf-name').textContent === " + JSON.stringify(OTHER.name), 3000, "the pick to land in the card");
  assert.ok(!(await ev("!!document.querySelector('#sheetBody [data-rfconfirm]')")), "the goal editor's own sheet was replaced by the confirm sheet");
  assert.ok(await ev("!!document.querySelector('#sheetBody #s_date')"), "the goal's form left the sheet");
  // Closed without saving: the plan's race is the one it had (R1's rule, still true with the new list).
  await tap("#sheetClose");
  await waitFor("!document.getElementById('sheetOv').classList.contains('on')", 2000, "the goal sheet to close");
  assert.equal(await ev("profile.raceEvent.id"), RACE.id, "a race picked in a sheet closed without saving became the plan's race");
});

test("a 13-year-old's race page: 5K races only, no chips, and a way to add their own", async () => {
  await ev(wizardAt("race", "youth13"));
  await waitFor("state.screen === 'wizard' && wizStepIds()[state.wizStep] === 'race' && document.querySelector('#rfList [data-rfpick]')", 4000, "a 13-year-old's race page");
  const ids = await ev("[...document.querySelectorAll('#rfList [data-rfpick]')].map((b) => b.getAttribute('data-rfpick'))") as string[];
  assert.ok(ids.length >= 1, "a 13-year-old's list is empty");
  for (const id of ids) assert.equal(RACE_DIRECTORY.find((r) => r.id === id)!.dist, "5k", "a 13-year-old is offered " + id);
  assert.equal(await ev("document.querySelectorAll('[data-rfdist]').length"), 0, "one distance is shown as a choice of chips");
  assert.ok(await ev("!!document.querySelector('[data-rfmanual]')"), "a 13-year-old cannot add their own race");
  // A half marathon is not found, whatever is typed.
  await type(RACE.name);
  await waitFor("/No race in our list matches/.test(document.getElementById('rfList').textContent)", 3000, "a half marathon to be refused");
  assert.deepEqual(await ev(FITS), []);
});
