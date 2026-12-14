import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { openBrowser, type Session } from "./share-export-harness.ts";

/**
 * R10 — THE PLAN PAGE'S RACE CARD (PLAN.md Track R, 2026-12-14): the race this plan builds to — its name, its day, where
 * it is and how many days are left; a tap opens the race's sheet, Change opens Manage plan.
 *
 * In a real browser, on the real build at 375 x 812:
 *   1. a race the runner typed (a distance and a day): the card names the distance, the day and the days to go — counted
 *      here in Node, not by the app — and draws NO place; it sits on the page's own grid, under its own heading;
 *   2. the tap opens the sheet (the same facts, the runner's target), and both ways on land on the Manage plan page;
 *   3. a race from the list: its own name, date and place, on the card and in the sheet;
 *   4. no card with no race, on the example plan or after race day; "Race day is today" on the day; a name is escaped;
 *   5. the Plan tour points at the card.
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
  // The seed's own runner: a half marathon 20 weeks from today, a target of 1:55:00, no race from the list.
  await ev(profileSeed());
  await go("/?v=2");
  await waitFor("typeof managePlanHtml === 'function' && !document.getElementById('splash')", 15000, "the app to start on the seeded runner");
  await ev("(() => { const w = document.getElementById('welcomeback'); if (w) w.click(); return 1; })()");
  await waitFor("!document.getElementById('welcomeback')", 8000, "the welcome-back to leave");
});
after(() => { try { s && s.close(); } catch (e) {} try { server && server.close(); } catch (e) {} });

const toPlan = async () => {
  await ev("(() => { closeSheet(); state.screen = null; state.tab = 'plan'; render(); return 1; })()");
  await waitFor("document.querySelector('#view .plan-head')", 5000, "the Plan page");
};
/** Whole days from today (UTC) to an ISO date, counted here. */
const daysTo = (iso: string) => Math.round((Date.parse(iso + "T00:00:00Z") - Date.parse(new Date().toISOString().slice(0, 10) + "T00:00:00Z")) / 864e5);
const dateLabel = (iso: string) => { const d = new Date(iso + "T00:00:00Z");
  return ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][d.getUTCDay()] + " " + d.getUTCDate() + " " + ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][d.getUTCMonth()] + " " + d.getUTCFullYear(); };
const CARD = `(() => { const c = document.getElementById('planRace'); if (!c) return null; const q = (x) => { const e = c.querySelector(x); return e ? e.textContent : null; };
  return { name: q('.pr-name'), when: q('.pr-when'), place: q('.pr-place'), badge: q('.rf-badge'), days: document.getElementById('planRaceDays').textContent, change: q('.pr-change') }; })()`;
const FACTS = "[...document.querySelectorAll('#planRaceSheet .rc-fact')].map((f) => [f.querySelector('dt').textContent, f.querySelector('dd').textContent])";

test("BLOCKER: a race the runner typed — the distance, the day and the days to go, no place, on the page's own grid", async () => {
  await toPlan();
  const race = await ev("profile.raceDate") as string;
  assert.equal(daysTo(race), 140, "the seed's race is not 20 weeks off");
  assert.deepEqual(await ev(CARD), { name: "Half marathon", when: dateLabel(race), place: null, badge: "21.1", days: "140 days to go", change: "Change" });
  // Its own heading, directly above it, and the card after the plan's card and before the chart.
  await ev("(() => { document.getElementById('planRace').scrollIntoView({ block: 'center' }); return 1; })()");
  const lay = await ev(`(() => { const c = document.getElementById('planRace'), h = c.previousElementSibling, head = document.querySelector('#view .plan-head'), chart = document.getElementById('chart').closest('.card');
    const r = (e) => { const b = e.getBoundingClientRect(); return [Math.round(b.left), Math.round(b.right), Math.round(b.top), Math.round(b.bottom)]; };
    const hs = [...document.querySelectorAll('#view h2.sec')].map((x) => [x.textContent, Math.round(x.nextElementSibling.getBoundingClientRect().top - x.getBoundingClientRect().bottom), Math.round(x.getBoundingClientRect().top - x.previousElementSibling.getBoundingClientRect().bottom)]);
    const over = [...c.querySelectorAll('*')].filter((e) => e.getClientRects().length && (e.getBoundingClientRect().right > c.getBoundingClientRect().right + 0.5 || e.getBoundingClientRect().left < c.getBoundingClientRect().left - 0.5)).length;
    const open = document.getElementById('planRaceOpen').getBoundingClientRect(), ch = document.getElementById('planRaceChange').getBoundingClientRect();
    return { h: [h.tagName, h.className, h.textContent], card: r(c), head: r(head), chart: r(chart), hs, over, openH: Math.round(open.height),
      hitAbove: document.elementFromPoint(ch.left + ch.width / 2, ch.top - 5.5) === document.getElementById('planRaceChange'), hitBelow: document.elementFromPoint(ch.left + ch.width / 2, ch.bottom + 5.5) === document.getElementById('planRaceChange'), chH: parseFloat(getComputedStyle(document.getElementById('planRaceChange'), '::after').height),
      scrollW: document.documentElement.scrollWidth }; })()`) as any;
  assert.deepEqual(lay.h, ["H2", "sec", "Your race"]);
  assert.deepEqual(lay.card.slice(0, 2), lay.head.slice(0, 2), "the race card is not on the plan card's left and right edges");
  assert.deepEqual(lay.card.slice(0, 2), lay.chart.slice(0, 2), "…or the chart card's");
  assert.ok(lay.card[2] > lay.head[3] && lay.card[3] < lay.chart[2], "the race card is not between the plan's card and the chart");
  // ONE RHYTHM: every section heading on this page sits the same distance from the card under it and from the block above.
  const mine = lay.hs.find((x: any[]) => x[0] === "Your race"), others = lay.hs.filter((x: any[]) => x[0] !== "Your race");
  assert.ok(others.length >= 2, "no other headings to compare with");
  for (const o of others) { assert.equal(mine[1], o[1], "the gap under 'Your race' is not the gap under '" + o[0] + "'"); assert.equal(mine[2], o[2], "the gap above 'Your race' is not the gap above '" + o[0] + "'"); }
  assert.equal(lay.over, 0, "something sticks out of the race card");
  assert.ok(lay.openH >= 44, "the card's tap is under 44 px");
  assert.ok(lay.chH >= 44 && lay.hitAbove && lay.hitBelow, "Change has no 44 px hit area: " + JSON.stringify([lay.chH, lay.hitAbove, lay.hitBelow]));
  assert.ok(lay.scrollW <= 375, "the page scrolls sideways");
});

test("BLOCKER: the tap opens the race's sheet, and both ways on land on Manage plan", async () => {
  await toPlan();
  const race = await ev("profile.raceDate") as string;
  await ev("document.getElementById('planRaceOpen').click()");
  await waitFor(SHEET_UP + " && document.getElementById('planRaceSheet')", 3000, "the race's sheet");
  assert.equal(await ev("document.querySelector('#planRaceSheet .sheet-h').textContent"), "Half marathon");
  assert.deepEqual(await ev(FACTS), [["Date", dateLabel(race)], ["Time to go", "20 weeks"], ["Your target", "1:55:00"]]);
  assert.equal(await ev("[...document.querySelectorAll('#sheetBody *')].filter((e) => e.getClientRects().length && e.getBoundingClientRect().right > 376).length"), 0, "the sheet is wider than 375");
  await ev("document.getElementById('prsChange').click()");
  await waitFor("state.screen === 'manage' && document.querySelector('#view [data-mp=\"goal\"]') && !(" + SHEET_UP + ")", 5000, "Manage plan, from the sheet");
  await toPlan();
  await ev("document.getElementById('planRaceChange').click()");
  await waitFor("state.screen === 'manage' && document.querySelector('#view [data-mp=\"goal\"]')", 5000, "Manage plan, from Change");
  assert.equal(await ev(SHEET_UP), false, "Change opened a sheet");
});

test("BLOCKER: no card with no race, on the example plan or after race day; the day itself says so; a name is text", async () => {
  await toPlan();
  const r = await ev(`(() => { const keep = JSON.stringify(profile); const out = {}; const put = (o) => { Object.keys(profile).forEach((k) => delete profile[k]); Object.assign(profile, JSON.parse(keep), o); };
    const day = (n) => isoAdd(todayIso(), n).toISOString().slice(0, 10);
    try {
      put({ noRace: true }); out.noRace = planRaceCardHtml();
      put({ personalized: false }); out.example = planRaceCardHtml();
      put({ raceDate: day(-1) }); out.gone = planRaceCardHtml();
      put({ raceDate: day(0) }); out.today = planRaceCardHtml(); out.todayFacts = planRaceSheetHtml(planRaceFacts());
      put({ raceDate: day(1) }); out.one = planRaceCardHtml();
      put({ raceDate: day(2) }); out.two = planRaceCardHtml();
      put({ raceDate: '' }); out.blank = planRaceCardHtml();
      // A race from the list whose own day has gone, on a plan that moved off it: the race is over, so no card.
      put({ raceEvent: { id: 'x', name: 'Old Race', dist: 'half', date: day(-3), city: 'Leeds', country: 'GB' } }); out.oldNamed = planRaceCardHtml();
      // A parkrun as a race (R4): its name says where, so no place line.
      put({ goalDist: '5k', raceDate: day(30), raceEvent: { id: 'p', name: 'Bushy parkrun', dist: '5k', date: day(30), kind: 'parkrun' } }); out.parkrun = planRaceCardHtml();
      put({ raceEvent: { id: 'y', name: 'A <b>bold</b> & "quoted" 10K', dist: '10k', date: day(30), city: 'York', country: 'GB', region: 'North Yorkshire' }, goalDist: '10k', raceDate: day(30) });
      const d = document.createElement('div'); d.innerHTML = planRaceCardHtml(); out.escName = d.querySelector('.pr-name').textContent; out.escKids = d.querySelector('.pr-name').children.length; out.escAria = d.querySelector('.pr-main').getAttribute('aria-label');
      d.innerHTML = planRaceSheetHtml(planRaceFacts()); out.escSheet = d.querySelector('.sheet-h').textContent; out.escSheetKids = d.querySelector('.sheet-h').children.length;
    } finally { put({}); }
    out.back = planRaceCardHtml() !== ''; return out; })()`) as any;
  assert.equal(r.noRace, "", "a plan with no race has a race card");
  assert.equal(r.example, "", "the example plan's invented race has a card");
  assert.equal(r.gone, "", "a race that has been run still counts down");
  assert.equal(r.blank, "", "a plan with no date has a card");
  assert.equal(r.oldNamed, "", "a race whose own day has gone has a card");
  assert.match(r.today, /<b class="pr-days">Race day is today<\/b>/);
  assert.doesNotMatch(r.today, /to go/);
  assert.match(r.todayFacts, /<dt>Time to go<\/dt><dd>Today<\/dd>/);
  assert.match(r.one, /<b class="pr-days num">1<\/b> day to go/);
  assert.match(r.two, /<b class="pr-days num">2<\/b> days to go/);
  assert.match(r.parkrun, /Bushy parkrun/); assert.doesNotMatch(r.parkrun, /pr-place/);
  assert.equal(r.escName, 'A <b>bold</b> & "quoted" 10K'); assert.equal(r.escKids, 0, "a race's name became markup on the card");
  assert.match(r.escAria, /^A <b>bold<\/b> & "quoted" 10K, /);
  assert.equal(r.escSheet, 'A <b>bold</b> & "quoted" 10K'); assert.equal(r.escSheetKids, 0, "a race's name became markup in the sheet");
  assert.equal(r.back, true, "the runner's own profile was not put back");
});

test("BLOCKER: a race from the list — its own name, date and place, on the card and in the sheet; and the Plan tour points at the card", async () => {
  // A real race from the app's own list, far enough off to train for, with a place.
  const e = await ev("(() => { const lo = isoAdd(todayIso(), 16 * 7).toISOString().slice(0, 10); const e = RC.RACE_DIRECTORY.find((r) => r.dist === 'half' && r.city && r.country === 'GB' && r.date > lo); return e && { id: e.id, name: e.name, dist: e.dist, date: e.date, city: e.city, region: e.region || '', country: e.country }; })()") as any;
  assert.ok(e, "the race list has no half marathon far enough off");
  await ev("(() => { const p = JSON.parse(localStorage.getItem('rc_profile_v1')); p.raceEvent = " + JSON.stringify(e) + "; p.raceDate = " + JSON.stringify(e.date) + "; localStorage.setItem('rc_profile_v1', JSON.stringify(p)); return 1; })()");
  await go("/?v=3");
  await waitFor("typeof managePlanHtml === 'function' && !document.getElementById('splash')", 15000, "the app to start on the named race");
  await ev("(() => { const w = document.getElementById('welcomeback'); if (w) w.click(); return 1; })()");
  await waitFor("!document.getElementById('welcomeback')", 8000, "the welcome-back to leave");
  await toPlan();
  const place = await ev("racePlaceLabel(profile.raceEvent)") as string;
  assert.ok(place.includes(e.city), "the place label does not name the city");
  const n = daysTo(e.date);
  assert.deepEqual(await ev(CARD), { name: e.name, when: dateLabel(e.date), place, badge: "21.1", days: n + " days to go", change: "Change" });
  assert.equal(await ev("[...document.getElementById('planRace').querySelectorAll('*')].filter((x) => x.getClientRects().length && x.getBoundingClientRect().right > document.getElementById('planRace').getBoundingClientRect().right + 0.5).length"), 0, "a long name or place sticks out of the card");
  await ev("document.getElementById('planRaceOpen').click()");
  await waitFor(SHEET_UP + " && document.getElementById('planRaceSheet')", 3000, "the race's sheet");
  assert.equal(await ev("document.querySelector('#planRaceSheet .sheet-h').textContent"), e.name);
  const facts = await ev(FACTS) as string[][];
  assert.deepEqual(facts.map((f) => f[0]), ["Date", "Where", "Distance", "Time to go", "Your target"]);
  assert.deepEqual(facts.slice(0, 3), [["Date", dateLabel(e.date)], ["Where", place], ["Distance", await ev("RC.RACE_DIST_LABEL.half")]]);
  const w = Math.floor(n / 7), d = n % 7;
  assert.equal(facts[3]![1], w + " weeks" + (d ? " and " + d + (d === 1 ? " day" : " days") : ""));
  assert.match(await ev("document.querySelector('#planRaceSheet .rc-note').textContent") as string, /^Race day stays put while this race is chosen\./);
  await ev("closeSheet()");
  // The tour: a step for the card, and the card is there for it.
  const step = await ev("(() => { const st = tourDefs().plan.steps.find((x) => x.t === '#planRace'); return st ? [st.h, !!document.querySelector(st.t)] : null; })()") as [string, boolean] | null;
  assert.ok(step, "the Plan tour has no step for the race card");
  assert.deepEqual(step, ["Your race", true]);
});
