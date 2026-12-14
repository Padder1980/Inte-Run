import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { openBrowser, type Session } from "./share-export-harness.ts";
import { RACE_DIRECTORY_AS_OF } from "../src/plan/race-directory.ts";

/**
 * R4 — A PARKRUN AS A RACE, IN A REAL BROWSER AT PHONE WIDTH (PLAN.md Track R, 2026-12-03). The owner: "a parkrun is one
 * Saturday he picks".
 *
 * test/parkrun-app.test.ts holds each piece; this walks it the way a runner does — the real build, real taps and real
 * typing, 375 x 812: the race page's "A parkrun", its panel, the name typed (the box never rebuilt under the finger), a
 * Saturday, a Sunday refused, Train for this parkrun, the goal page, Start my plan — and a plan called "Hartlepool parkrun
 * Plan" whose race is on that Saturday. Then the same 5K plan's Add a race, which has no room for a parkrun. Every state
 * must fit 375 wide, and every word "parkrun" on screen must be drawn in lower case (a small-caps style would print it in
 * capitals — the computed style is read, not the source).
 *
 * The harness (server, clock, fresh store, first-run welcome) is R2's, test/race-page-browser.test.ts, copied as it is.
 */
const PAGE = readFileSync(new URL("../web/app.html", import.meta.url));
const addDays = (iso: string, n: number) => new Date(Date.parse(iso + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10);
const TODAY = addDays(RACE_DIRECTORY_AS_OF, 2);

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


/** Every element that draws the word parkrun itself: it must not be in capitals, by its own style or one it inherits. */
const LOWER = `(() => {
  const bad = [];
  document.querySelectorAll("body *").forEach((el) => {
    if (!el.getClientRects().length) return;
    const own = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join("");
    if (!/parkrun/i.test(own)) return;
    const tt = getComputedStyle(el).textTransform;
    if (tt !== "none") bad.push((el.className || el.tagName) + " is drawn with text-transform " + tt + ": " + own.trim().slice(0, 60));
    if (/Parkrun|PARKRUN/.test(own)) bad.push((el.className || el.tagName) + " writes it with a capital: " + own.trim().slice(0, 60));
  });
  return bad;
})()`;
const typeName = (v: string) => ev("(() => { const el = document.getElementById('prName'); el.value = " + JSON.stringify(v) + "; el.dispatchEvent(new Event('input', { bubbles: true })); return 1; })()");

test("BLOCKER: a new runner picks their parkrun and a Saturday — and the plan is a 5K on that Saturday, called after it", async () => {
  await ev(wizardAt("race", "adult"));
  await waitFor("wizStepIds()[state.wizStep] === 'race' && document.getElementById('rfQ')", 3000, "the race page");
  // "A parkrun" heads the list, above the popular races.
  assert.equal(await ev("document.querySelector('#rfList > *').getAttribute('data-rfparkrun')"), "", "the race page does not open on A parkrun");
  assert.deepEqual(await ev(LOWER), [], "the race page draws parkrun in capitals");
  await tap("#rfList [data-rfparkrun]");
  await waitFor("document.getElementById('prPanel') && document.getElementById('prName')", 3000, "the parkrun panel");
  assert.ok(!(await ev("!!document.getElementById('rfQ')")), "the race search is still drawn beside the panel");
  assert.deepEqual(await ev(FITS), [], "the parkrun panel does not fit 375 wide");
  assert.deepEqual(await ev(LOWER), [], "the panel draws parkrun in capitals");
  const sats = await ev("[...document.querySelectorAll('[data-prsat]')].map((b) => b.getAttribute('data-prsat'))") as string[];
  assert.equal(sats.length, 8);
  for (const d of sats) assert.equal(new Date(d + "T00:00:00Z").getUTCDay(), 6, d + " is not a Saturday");
  assert.ok(sats[0]! > TODAY && sats[0]! <= addDays(TODAY, 7), "the first chip is not the next Saturday");
  // Next with nothing chosen stays, and says what is missing.
  await tap("#wizNext");
  assert.equal(await step(), "race");
  assert.equal(await ev("state.wizErr"), "Type the name of your parkrun.");
  await waitFor("document.getElementById('prPanel')", 2000, "the panel after the refusal");
  // Typing repaints the read-back and never the box.
  await ev("(() => { window.__prn = document.getElementById('prName'); return 1; })()");
  await typeName("hartlepool");
  assert.ok(await ev("window.__prn === document.getElementById('prName')"), "typing rebuilt the name box");
  assert.equal(await ev("document.getElementById('prSum').innerText.trim()"), "Now pick the Saturday.");
  // A Sunday in the date box is refused with the reason; nothing is chosen.
  const sunday = addDays(sats[2]!, 1);
  await ev("(() => { const d = document.getElementById('prDate'); d.value = " + JSON.stringify(sunday) + "; d.dispatchEvent(new Event('change', { bubbles: true })); return 1; })()");
  assert.match(String(await ev("document.getElementById('prErr').textContent")), /is not a Saturday\. Pick a Saturday\.$/);
  assert.equal(await ev("RACE_FINDER.pr.date"), "");
  // A Saturday chip: lit, the read-back shows the parkrun as it will be saved, and still nothing is taken.
  await tap('[data-prsat="' + sats[5] + '"]');
  assert.equal(await ev("document.querySelector('[data-prsat].on').getAttribute('data-prsat')"), sats[5]);
  assert.equal(await ev("document.getElementById('prErr').textContent"), "");
  assert.equal(await ev("document.querySelector('#prSum .rf-name').textContent"), "Hartlepool parkrun");
  assert.match(String(await ev("document.getElementById('prSum').innerText")), /Your plan will be called Hartlepool parkrun Plan\./);
  assert.equal(await ev("wizRaceChosen()"), null, "the parkrun was taken before the runner said so");
  assert.deepEqual(await ev(FITS), [], "the filled panel does not fit 375 wide");
  assert.deepEqual(await ev(LOWER), []);
  // Train for this parkrun: on to the goal page, a 5K on that Saturday, with the parkrun on it.
  await tap("[data-pruse]");
  await waitFor("wizStepIds()[state.wizStep] === 'goal' && document.querySelector('.rf-chosen')", 3000, "the goal page with the parkrun on it");
  assert.equal(await ev("document.querySelector('.rf-chosen .rf-name').textContent"), "Hartlepool parkrun");
  assert.deepEqual(await ev("[document.getElementById('s_dist').value, document.getElementById('s_date').value, !!document.getElementById('wizUseDate')]"),
    ["5k", sats[5], false], "the goal page does not hold a 5K on the Saturday, or offers to move race day");
  assert.deepEqual(await ev(FITS), [], "the goal page does not fit 375 wide with a parkrun chosen");
  // Through the rest, and Start my plan.
  await ev("(() => { draft.wizRemind = '0'; return 1; })()");
  for (let i = 0; i < 9 && (await step()) !== "summary"; i++) {
    const at = await step();
    // R9b: "Which days can you run?" — five days ticked with real taps (Sunday, the default long-run day, among them).
    if (at === "days") for (const d of [0, 1, 3, 5, 6]) {
      await tap('[data-wizavail="' + d + '"]');
      await waitFor("document.querySelector('[data-wizavail=\"" + d + "\"]').getAttribute('aria-pressed') === 'true'", 3000, "day " + d + " ticked");
    }
    await tap("#wizNext");
    await waitFor("wizStepIds()[state.wizStep] !== " + JSON.stringify(at) + " || state.wizErr", 5000, "Next from " + at);
    assert.equal(await ev("state.wizErr"), null, "Next stopped on " + at);
  }
  assert.equal(await step(), "summary");
  await tap("#wizNext");
  await waitFor("state.screen !== 'wizard' && profile.personalized === true", 8000, "the plan to start");
  // R8b: the plan moment ends on "Your plan is ready"; Go to Today closes it.
  await waitFor("document.getElementById('pmGo')", 4000, "Your plan is ready");
  await tap("#pmGo");
  assert.deepEqual(await ev("profile.raceEvent"), { kind: "parkrun", name: "Hartlepool parkrun", dist: "5k", date: sats[5] }, "the plan was not saved with the parkrun");
  assert.deepEqual(await ev("[profile.goalDist, profile.raceDate, profile.noRace === true]"), ["5k", sats[5], false]);
  assert.deepEqual(await ev("raceDayFixed()"), await ev("profile.raceEvent"), "race day is not held for the parkrun");
  const races = await ev("RAW.weeks.flatMap((w) => w.sessions.filter((s) => s.type === 'race').map((s) => isoAdd(w.startDateIso, s.dayOfWeek).toISOString().slice(0, 10)))") as string[];
  assert.deepEqual(races, [sats[5]], "the plan's race is not on the parkrun's Saturday");
  await tap('#nav [data-tab="plan"]');
  await waitFor("state.tab === 'plan' && document.querySelector('#view .plan-head')", 4000, "the Plan page");
  assert.ok(String(await ev("document.querySelector('#view .plan-head').innerText")).includes("Hartlepool parkrun Plan"), "the Plan page is not called after the parkrun");
  assert.deepEqual(await ev(LOWER), [], "the Plan page draws parkrun in capitals");

  // The same 5K plan's Add a race: no room for a parkrun, said plainly.
  await ev("(() => { planAction('manage'); manageAction('race'); return 1; })()");
  await waitFor("document.getElementById('sheetOv').classList.contains('on') && /A parkrun\\?/.test(document.getElementById('sheetBody').innerText)", 3000, "Add a race's no-room sheet");
  assert.match(String(await ev("document.getElementById('sheetBody').innerText")), /A parkrun is a 5K, the same distance as your race, so this plan has no room for one as a race of its own\./);
  assert.equal(await ev("document.querySelectorAll('#sheetBody [data-rfparkrun]').length"), 0);
  assert.deepEqual(await ev(FITS), [], "the no-room sheet does not fit 375 wide");
  assert.deepEqual(await ev(LOWER), []);
});
