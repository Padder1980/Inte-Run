import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { openBrowser, type Session } from "./share-export-harness.ts";

/**
 * THE PLAN PAGE'S "YOUR RACE IS … AWAY" NOTE COUNTS FROM TODAY (2026-12-14).
 *
 * The note is drawn when a race is further off than the longest block its distance gets (a half: 20 weeks), so the plan
 * is only the block and the weeks before it are the runner's own. It read summary.totalWeeks, which the engine counts
 * from the Monday the plan STARTED: "23 weeks away" was right in the plan's first week and wrong on every day after, and
 * it went on saying "until it begins" once the block had begun.
 *
 * In a real browser, on the real build at 375 x 812, with every figure counted HERE and not by the app:
 *   1. a plan made today: the time to race day (the race sheet's own words) and the Monday the block begins — which is
 *      the plan's own first week;
 *   2. the SAME plan made three weeks ago says exactly the same — and not the engine's count from the start;
 *   3. once the block has begun there is no note, however long ago the plan was made; the Monday before, there still is;
 *   4. who sees it is unchanged: one week before the block is not enough, and a plan with no race has no note;
 *   5. a race from the list is counted to its own day; the note fits the page.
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

const todayIso = () => new Date().toISOString().slice(0, 10);
const add = (iso: string, n: number) => new Date(Date.parse(iso + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10);
const monday = (iso: string) => add(iso, -((new Date(iso + "T00:00:00Z").getUTCDay() + 6) % 7));
const daysTo = (iso: string) => Math.round((Date.parse(iso + "T00:00:00Z") - Date.parse(todayIso() + "T00:00:00Z")) / 864e5);
/** The race sheet's "Time to go", written out here. */
const away = (iso: string) => { const d = daysTo(iso), w = Math.floor(d / 7), r = d % 7; return w + " weeks" + (r ? " and " + r + (r === 1 ? " day" : " days") : ""); };
const dateLabel = (iso: string) => { const d = new Date(iso + "T00:00:00Z");
  return ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][d.getUTCDay()] + " " + d.getUTCDate() + " " + ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][d.getUTCMonth()] + " " + d.getUTCFullYear(); };
const BLOCK = 20;   // a half marathon's longest block (MAX_STRUCTURED_WEEKS.half) — asserted against the plan below
/** The Sunday of the week `n` weeks after this one. */
const sundayIn = (n: number) => add(monday(todayIso()), n * 7 + 6);
const noteFor = (race: string, block: number) => "Your race is " + away(race) + " away \u2014 this is your " + block + "-week structured build, which begins on " +
  dateLabel(add(monday(race), -(block - 1) * 7)) + ". Until it begins, keep running easy and consistent to bank the base.";

/** Lay the plan for a start day and a race day, on the Plan page; read the note and the plan's own figures. */
const lay = async (over: object) => {
  const r = await ev(`(() => { Object.assign(profile, ${JSON.stringify(over)}); recompute(); closeSheet(); state.screen = null; state.tab = 'plan'; render();
    const n = document.querySelectorAll('#view #planLead'), all = [...document.querySelectorAll('#view .plan-note')].map((x) => x.textContent);
    return { count: n.length, text: n.length ? n[0].textContent : null, away: all.filter((x) => /Your race is/.test(x)).length,
      total: PLAN.summary.totalWeeks, block: PLAN.summary.structuredWeeks, first: PLAN.weeks[firstShownWeek()].startIso, last: PLAN.weeks[PLAN.weeks.length - 1].startIso,
      start: profile.startDateIso, race: profile.raceDate, scrollW: document.documentElement.scrollWidth }; })()`) as any;
  return r;
};

test("BLOCKER: a plan made today — the time to race day and the Monday the block begins, each counted here", async () => {
  const race = sundayIn(24);
  const r = await lay({ startDateIso: todayIso(), raceDate: race, raceEvent: null, noRace: false });
  assert.equal(r.block, BLOCK, "a half 25 weeks off did not get its 20-week block");
  assert.equal(r.total, 25, "the engine counts 25 calendar weeks from this plan's start");
  assert.equal(r.count, 1, "no note on a plan with five weeks before its block");
  assert.equal(r.text, noteFor(race, BLOCK));
  // The Monday it names is the plan's own first week — not a sum that merely agrees with itself.
  assert.equal(r.first, add(monday(race), -(BLOCK - 1) * 7), "the block does not begin on the Monday the note names");
  assert.equal(r.last, monday(race), "the plan's last week is not race week");
  assert.equal(r.away, 1, "the note is drawn twice");
});

test("BLOCKER: the same plan made three weeks ago says the same — today's count, not the count from its start", async () => {
  const race = sundayIn(24);
  const r = await lay({ startDateIso: add(todayIso(), -21), raceDate: race, raceEvent: null, noRace: false });
  assert.equal(r.start, add(todayIso(), -21), "the plan's start moved");
  assert.equal(r.total, 28, "the engine counts this plan's weeks from its start, three weeks ago");
  assert.equal(r.text, noteFor(race, BLOCK), "the note changed with the day the plan was made");
  assert.ok(!/\b28 weeks\b/.test(r.text), "the note shows the count from the plan's start");
  assert.equal(r.first, add(monday(race), -(BLOCK - 1) * 7));
});

test("BLOCKER: once the block has begun there is no note; the week before it begins there still is", async () => {
  // A plan made ten weeks ago for a race 15 calendar weeks off: 25 weeks from its start, and the block began five weeks ago.
  const begun = await lay({ startDateIso: add(todayIso(), -70), raceDate: sundayIn(14), raceEvent: null, noRace: false });
  assert.ok(begun.total - begun.block >= 2, "this plan never had weeks before its block: " + JSON.stringify(begun));
  assert.ok(begun.first < todayIso(), "the block has not begun");
  assert.equal(begun.away, 0, "the note still says 'until it begins' after the block began");
  // The block begins THIS Monday (the week we are in): begun, so no note — on a Monday as on any other day.
  const thisWeek = await lay({ startDateIso: add(todayIso(), -42), raceDate: sundayIn(BLOCK - 1), raceEvent: null, noRace: false });
  assert.equal(thisWeek.first, monday(todayIso()));
  assert.ok(thisWeek.total - thisWeek.block >= 2);
  assert.equal(thisWeek.away, 0, "the note is drawn in the block's first week");
  // The block begins NEXT Monday: not begun, so the note is there and names that Monday.
  const race = sundayIn(BLOCK);
  const next = await lay({ startDateIso: add(todayIso(), -42), raceDate: race, raceEvent: null, noRace: false });
  assert.equal(next.first, add(monday(todayIso()), 7));
  assert.equal(next.text, noteFor(race, BLOCK));
  assert.ok(next.text.includes("begins on " + dateLabel(add(monday(todayIso()), 7))));
});

test("BLOCKER: who sees it is unchanged — one week before the block is not enough, and no race means no note", async () => {
  const one = await lay({ startDateIso: todayIso(), raceDate: sundayIn(BLOCK), raceEvent: null, noRace: false });
  assert.equal(one.total - one.block, 1, "this plan has one week before its block");
  assert.equal(one.away, 0, "a plan with one week before its block gained the note");
  const fits = await lay({ startDateIso: todayIso(), raceDate: sundayIn(BLOCK - 1), raceEvent: null, noRace: false });
  assert.equal(fits.total - fits.block, 0);
  assert.equal(fits.away, 0);
  // The plan this compares with HAS the note; only the one answer changes, and the plan is not laid again.
  const html = await ev(`(() => { Object.assign(profile, { startDateIso: todayIso(), raceDate: ${JSON.stringify(sundayIn(24))}, raceEvent: null, noRace: false }); recompute();
    const keep = JSON.stringify(profile); const put = (o) => { Object.keys(profile).forEach((k) => delete profile[k]); Object.assign(profile, JSON.parse(keep), o); };
    const out = { on: planLeadNoteHtml() };
    try { put({ noRace: true }); out.noRace = planLeadNoteHtml(); put({ raceDate: '' }); out.blank = planLeadNoteHtml(); put({ raceDate: 'soon' }); out.words = planLeadNoteHtml(); }
    finally { put({}); }
    return out; })()`) as any;
  assert.ok(html.on.includes('id="planLead"'), "the note is not drawn for the plan this test compares with");
  assert.equal(html.noRace, "", "a plan with no race has the note");
  assert.equal(html.blank, "", "a blank race day drew a note");
  assert.equal(html.words, "", "a race day that is not a date drew a note");
});

test("BLOCKER: with a race from the list the note is the same, to the day, and it fits the page", async () => {
  // The longest wording the note can carry: weeks AND days, a long month. A race on a Saturday, so the days show.
  const race = add(sundayIn(30), -1);
  const r = await lay({ startDateIso: add(todayIso(), -14), raceDate: race, noRace: false,
    raceEvent: { id: "x-test", name: "Great Test Half", dist: "half", date: race, city: "Leeds", region: "West Yorkshire", country: "GB" } });
  assert.equal(r.race, race);
  assert.equal(r.text, noteFor(race, BLOCK));
  assert.ok(r.scrollW <= 375, "the page scrolls sideways");
  const box = await ev(`(() => { const n = document.getElementById('planLead'), head = document.querySelector('#view .plan-head'), b = n.getBoundingClientRect(), h = head.getBoundingClientRect();
    return { l: Math.round(b.left), r: Math.round(b.right), hl: Math.round(h.left), hr: Math.round(h.right), over: [...n.querySelectorAll('*')].filter((e) => e.getBoundingClientRect().right > b.right + 0.5).length }; })()`) as any;
  assert.deepEqual([box.l, box.r], [box.hl, box.hr], "the note is not on the plan card's edges");
  assert.equal(box.over, 0, "something sticks out of the note");
});
