import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { openBrowser, type Session } from "./share-export-harness.ts";

/**
 * R7 — THE PROFILE IS AN ACCOUNT PAGE (PLAN.md Track R, 2026-12-11).
 *
 * The owner, from Runna's: photo, name and Edit profile; a strip of the runner's own figures; one line to Manage plan;
 * My stuff, My preferences, Inte-Run; Delete everything at the foot. Only rows for things that exist.
 *
 * In a real browser, on the real build at 375 x 812:
 *   1. with no runs there is no figures strip at all; with runs it shows the history's own totals and never a 0;
 *   2. EVERY row on the page does something when tapped (derived from the rendered page, nothing listed here) —
 *      "looks live, does nothing" is this project's most repeated defect;
 *   3. Find a race → a race → "Train for this race" opens plan setup with that race chosen, and leaving plan setup
 *      changes nothing about the plan the runner is on.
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
const openProfile = async () => {
  await ev("(() => { try { closeTour(); } catch (e) {} closeSheet(); state.screen = null; state.support = null; state.tab = 'today'; render(); document.getElementById('profileBtn').click(); return 1; })()");
  await waitFor("state.screen === 'profile' && document.querySelector('#view .pf-id')", 5000, "the Profile");
};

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
  await waitFor("typeof viewProfile === 'function' && !document.getElementById('splash')", 15000, "the app to start on the seeded runner");
  await ev("(() => { const w = document.getElementById('welcomeback'); if (w) w.click(); return 1; })()");
  await waitFor("!document.getElementById('welcomeback')", 8000, "the welcome-back to leave");
});
after(() => { try { s && s.close(); } catch (e) {} try { server && server.close(); } catch (e) {} });

test("BLOCKER: the Profile is an account page — its groups, Edit profile, the Manage plan line, Delete everything", async () => {
  await ev("(() => { state.hist = []; return 1; })()");
  await openProfile();
  assert.deepEqual(await ev("[...document.querySelectorAll('#view .pf-sec > span:first-child')].map((x) => x.textContent)"),
    ["My stuff", "My preferences", "Inte-Run"]);
  assert.equal(await ev("!!document.querySelector('#view .pf-id [data-pf=\"setup:you\"].pf-editp')"), true, "no Edit profile by the name");
  assert.match(await ev("document.querySelector('#view .pf-mgline').textContent") as string, /Your plan and training settings are in Manage plan/);
  assert.equal(await ev("!!document.querySelector('#view [data-pf=\"delete\"]')"), true, "no Delete everything");
  // No runs, no strip — never a row of zeros.
  assert.equal(await ev("!!document.querySelector('#view .pf-stats')"), false, "the figures strip shows with no runs");
  assert.equal(await ev("document.documentElement.scrollWidth <= 375 && document.getElementById('view').scrollWidth <= document.getElementById('view').clientWidth + 1"), true, "the page scrolls sideways");
});

test("BLOCKER: the figures are the history's own, and never 0", async () => {
  // Three runs: two this week (so a streak), one with no distance (so km and time are the other two's).
  await ev(`(() => {
    const iso = (n) => isoAdd(todayIso(), -n).toISOString().slice(0, 10);
    state.hist = [{ i: "a", d: iso(0), k: 5.24, s: 1800 }, { i: "b", d: iso(1), k: 10, s: 3660 }, { i: "c", d: iso(2), k: 0, s: 0 }];
    return 1; })()`);
  await openProfile();
  const cells = await ev("[...document.querySelectorAll('#view .pf-st')].map((c) => [c.querySelector('b').textContent, c.querySelector('span').textContent])") as string[][];
  const want = await ev("(() => { const t = logTotals(); return { runs: t.runs, km: Math.round(t.km * 10) / 10, streak: logStreakWeeks() }; })()") as { runs: number; km: number; streak: number };
  assert.deepEqual(cells[0], [String(want.runs), "runs"]);
  assert.deepEqual(cells[1], [String(want.km), "km"]);
  assert.deepEqual(cells[2], ["1h 31m", "time"]);
  if (want.streak > 0) assert.deepEqual(cells[3], [String(want.streak), "week streak"]);
  else assert.equal(cells.length, 3, "a streak of 0 is shown");
  for (const c of cells) assert.notEqual(c[0], "0", "a figure reads 0: " + c.join(" "));
  // A runner with a gap of weeks has no streak, and the cell goes rather than reading 0.
  await ev(`(() => { state.hist = [{ i: "a", d: isoAdd(todayIso(), -60).toISOString().slice(0, 10), k: 5, s: 1500 }]; return 1; })()`);
  await openProfile();
  assert.equal(await ev("logStreakWeeks()"), 0);
  assert.deepEqual(await ev("[...document.querySelectorAll('#view .pf-st span')].map((x) => x.textContent)"), ["run", "km", "time"]);
});

test("BLOCKER: every row on the Profile does something when tapped", async () => {
  await openProfile();
  const acts = await ev("[...new Set([...document.querySelectorAll('#view [data-pf]')].map((b) => b.dataset.pf))]") as string[];
  assert.ok(acts.length >= 18, "only " + acts.length + " rows found");
  const sig = "JSON.stringify([state.screen, state.tab, state.support, state.actTab, state.setupFocus, !!(" + SHEET_UP + "), " +
    "document.documentElement.getAttribute('data-theme'), localStorage.getItem('interun_tour_seen_v1'), (document.getElementById('sheetBody') || {}).textContent || ''])";
  for (const a of acts) {
    await openProfile();
    const before = await ev(sig);
    await ev("document.querySelector('#view [data-pf=\"" + a + "\"]').click(); 1");
    await sleep(150);
    const after = await ev(sig);
    assert.notEqual(after, before, "the Profile row " + a + " did nothing");
    // A Support page it opens is one supportDetail knows — an unknown id falls through to the guides, which looks live.
    if (await ev("state.tab === 'support' && !!state.support")) {
      assert.equal(await ev("supportDetail.toString().includes('id === \"' + state.support + '\"')"), true, "the Profile row " + a + " opens a page that does not exist: " + await ev("state.support"));
    }
    if (a === "delete") {
      // The existing confirm — and it is NOT confirmed here.
      assert.match(await ev("document.getElementById('sheetBody').textContent") as string, /Delete everything\?/);
      await ev("closeSheet(); 1");
      assert.ok((await ev("JSON.parse(localStorage.getItem('rc_profile_v1') || 'null')")) !== null, "the profile went");
    }
    if (a === "theme") await ev("(() => { const t = document.getElementById('themeBtn'); if (t) t.click(); return 1; })()");
    // A Support page opened from the Profile comes back to it.
    if (await ev("!!document.getElementById('supBack')")) {
      assert.match(await ev("document.getElementById('supBack').textContent") as string, /Profile/, "the " + a + " page's back does not say Profile");
      await ev("document.getElementById('supBack').click(); 1");
      await waitFor("state.screen === 'profile'", 3000, "back to the Profile from " + a);
    }
  }
});

test("BLOCKER: Find a race → Train for this race opens plan setup with that race chosen, and changes nothing until then", async () => {
  const planBefore = await ev("JSON.stringify([profile.goalDist, profile.raceDate, profile.raceEvent || null, PLAN.weeks.length])");
  await openProfile();
  await ev("document.querySelector('#view [data-pf=\"races\"]').click(); 1");
  await waitFor("state.screen === 'races' && document.querySelector('#view .rf-row[data-rfpick]')", 5000, "Find a race");
  assert.equal(await ev("document.getElementById('topTitle').textContent"), "Find a race");
  assert.equal(await ev("!!document.querySelector('#view [data-rfparkrun], #view [data-rfmanual]')"), false, "plan setup's own controls are on Find a race");
  const id = await ev("document.querySelector('#view .rf-row[data-rfpick]').dataset.rfpick") as string;
  const name = await ev("RC.RACE_DIRECTORY.find((r) => r.id === " + JSON.stringify(id) + ").name") as string;
  await ev("document.querySelector('#view .rf-row[data-rfpick]').click(); 1");
  await waitFor(SHEET_UP + " && document.querySelector('#sheetBody [data-rfconfirm]')", 3000, "the race's sheet");
  assert.match(await ev("document.getElementById('sheetBody').textContent") as string, /doesn’t change unless you finish/);
  await ev("document.querySelector('#sheetBody [data-rfconfirm]').click(); 1");
  await waitFor("state.screen === 'wizard' && !(" + SHEET_UP + ")", 5000, "plan setup");
  // Through every page up to the race page, as rendered (each page captures and restores the answers).
  const raceAt = await ev("wizStepIds().indexOf('race')") as number;
  assert.ok(raceAt > 0, "plan setup has no race page for this runner");
  for (let i = 0; i <= raceAt; i++) await ev("(() => { captureSetupFields(); state.wizStep = " + i + "; render(); return 1; })()");
  assert.equal(await ev("(wizRaceChosen() || {}).id"), id, "the race is not chosen in plan setup");
  assert.match(await ev("(document.querySelector('#view .rf-chosen') || {}).textContent || ''") as string, new RegExp(name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  // Leaving plan setup changes nothing.
  await ev("(() => { state.wizStep = 0; render(); document.getElementById('wizBack').click(); return 1; })()");
  await waitFor("state.screen === null", 3000, "out of plan setup");
  assert.equal(await ev("JSON.stringify([profile.goalDist, profile.raceDate, profile.raceEvent || null, PLAN.weeks.length])"), planBefore, "the plan changed");
  // And back from Find a race is the Profile.
  await openProfile();
  await ev("document.querySelector('#view [data-pf=\"races\"]').click(); 1");
  await waitFor("state.screen === 'races'", 3000, "Find a race");
  await ev("document.getElementById('racesBack').click(); 1");
  await waitFor("state.screen === 'profile'", 3000, "back to the Profile");
});
