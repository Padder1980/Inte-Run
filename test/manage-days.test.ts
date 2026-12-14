import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { openBrowser, type Session } from "./share-export-harness.ts";

/**
 * R9c — CHANGING YOUR DAYS MID-PLAN (PLAN.md Track R, 2026-12-14). Manage plan › Days and long-run day has the tick list.
 *
 * In a real browser, on the real build at 375 x 812, on a runner two weeks into a plan:
 *   1. the tick list starts on "any day"; too few days, or the long-run day unticked, is refused by the save in plain
 *      words and nothing is previewed or changed;
 *   2. the preview has a "Your running days" row (weekday names from the engine's layout) and says which Monday the new
 *      days start on; the save stores the ticks AND what they were before that Monday;
 *   3. NO WEEK BEFORE THAT MONDAY CHANGES (session for session), and from it every run but a race is on a ticked day;
 *   4. a second change the same week keeps the one entry, and changing back drops it — the plan is the plan it was;
 *   5. the offers that add a day never pass the ticks; the move row marks unticked days for a run and still lets it move.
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
  // ⚠️ A RACE 15 WEEKS OUT, so the plan's weeks reach back to the start two weeks ago: the seed's own race (20 weeks out)
  // makes a block whose first week is NEXT week, and then there is no week before the Monday to protect.
  await ev(profileSeed({ daysPerWeek: 5, volKm: 40, raceDate: new Date(Date.now() + 15 * 7 * 864e5).toISOString().slice(0, 10) }));
  await go("/?v=2");
  await waitFor("typeof managePlanHtml === 'function' && !document.getElementById('splash')", 15000, "the app to start on the seeded runner");
  await ev("(() => { const w = document.getElementById('welcomeback'); if (w) w.click(); return 1; })()");
  await waitFor("!document.getElementById('welcomeback')", 8000, "the welcome-back to leave");
});
after(() => { try { s && s.close(); } catch (e) {} try { server && server.close(); } catch (e) {} });

const openManage = async () => {
  await ev("(() => { closeSheet(); state.screen = null; state.tab = 'plan'; render(); document.querySelector('#view .pa-tile[data-pact=\"manage\"]').click(); return 1; })()");
  await waitFor("state.screen === 'manage' && document.querySelector('#view .mg [data-mp]')", 5000, "the Manage plan page");
};


const openDays = async () => {
  await openManage();
  await ev("document.querySelector('#view [data-mp=\"days\"]').click()");
  await waitFor(SHEET_UP + " && state.setupFocus === 'days' && document.getElementById('availDaysBox')", 3000, "the days question");
};
const tick = async (d: number) => {
  const was = await ev("document.querySelector('#sheetBody [data-availday=\"" + d + "\"]').getAttribute('aria-pressed')");
  await ev("document.querySelector('#sheetBody [data-availday=\"" + d + "\"]').click(); 1");
  await waitFor("document.querySelector('#sheetBody [data-availday=\"" + d + "\"]').getAttribute('aria-pressed') !== " + JSON.stringify(was), 3000, "day " + d);
};
/** Tap until exactly these days are ticked (the form keeps unsaved answers when it is reopened, as every question does). */
const setTicks = async (want: number[]) => {
  const now = await ev("[...document.querySelectorAll('#sheetBody [data-availday]')].map((b) => b.getAttribute('aria-pressed') === 'true')") as boolean[];
  for (let d = 0; d < 7; d++) if (now[d] !== want.includes(d)) await tick(d);
};
const MON = "isoAdd(weekMondayOf(todayIso()), 7).toISOString().slice(0, 10)";
const BEFORE = "JSON.stringify(RAW.weeks.filter((w) => weekMondayOf(w.startDateIso) < " + MON + "))";
const saveThrough = async () => {
  await ev("document.getElementById('saveProfile').click()");
  await waitFor("document.getElementById('piGo')", 5000, "What changes in your plan");
};
let ORIGINAL = "", ORIGINAL_BEFORE = "";

test("BLOCKER: the tick list — any day to start with; too few days or an unticked long-run day is refused in words", async () => {
  // ⚠️ ONE SAVE WITH NOTHING CHANGED FIRST. The seeded runner is a legacy profile: its first save through the form also
  // stores the strength answers the form shows (length, level, kit), which re-places strength in every week. That is the
  // form's own, older behaviour — taken out here so that what follows measures the change of days and nothing else.
  await openDays();
  await ev("document.getElementById('saveProfile').click()");
  await waitFor("document.getElementById('piGo')", 5000, "the first save's preview");
  assert.equal(await ev("[...document.querySelectorAll('#sheetBody .pi-row .pi-l')].some((x) => x.textContent === 'Your running days')"), false, "an untouched tick list is previewed as a change of days");
  await ev("document.getElementById('piGo').click()");
  await waitFor("state.screen === 'manage' && !(" + SHEET_UP + ")", 20000, "the first save");
  assert.equal(await ev("profile.availDays === undefined && profile.availDaysWas === undefined"), true, "a save with no ticks stored some");
  ORIGINAL = await ev("JSON.stringify(RAW.weeks)") as string;
  ORIGINAL_BEFORE = await ev(BEFORE) as string;
  assert.ok(JSON.parse(ORIGINAL_BEFORE).length >= 2, "the runner has no weeks before next Monday to protect");
  await openDays();
  const btns = await ev("[...document.querySelectorAll('#sheetBody [data-availday]')].map((b) => { const r = b.getBoundingClientRect(); return [b.textContent, b.getAttribute('aria-pressed'), Math.round(r.width) >= 44 && Math.round(r.height) >= 44]; })") as Array<[string, string, boolean]>;
  assert.deepEqual(btns.map((b) => b[0]), ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]);
  assert.ok(btns.every((b) => b[1] === "false" && b[2]), "a day starts ticked, or is under 44 px: " + JSON.stringify(btns));
  assert.match(await ev("document.querySelector('#sheetBody .avail-note').textContent") as string, /^Any day.*starts next Monday/);
  assert.equal(await ev("[...document.querySelectorAll('#sheetBody *')].filter((e) => e.getClientRects().length && e.getBoundingClientRect().right > 376).length"), 0, "the tick list is wider than 375");
  // Five runs a week: three days is too few.
  for (const d of [1, 3, 5]) await tick(d);
  assert.match(await ev("document.querySelector('#sheetBody .avail-note[role=alert]').textContent") as string, /tick at least 5 days — you’ve ticked 3/);
  await ev("document.getElementById('saveProfile').click()");
  await waitFor("document.getElementById('setupErr') && document.getElementById('setupErr').textContent", 3000, "the refusal");
  assert.match(await ev("document.getElementById('setupErr').textContent") as string, /tick at least 5 days/);
  assert.equal(await ev("!!document.getElementById('piGo')"), false, "too few days reached the preview");
  // Five days without Sunday, the long-run day.
  for (const d of [0, 2]) await tick(d);
  assert.match(await ev("document.querySelector('#sheetBody .avail-note[role=alert]').textContent") as string, /long-run day \(Sunday\) isn’t one of the days you ticked/);
  await ev("document.getElementById('saveProfile').click()");
  await waitFor("/long-run day/.test(document.getElementById('setupErr').textContent)", 3000, "the long-run refusal");
  assert.equal(await ev("!!document.getElementById('piGo')"), false, "an unticked long-run day reached the preview");
  assert.equal(await ev("profile.availDays === undefined && profile.availDaysWas === undefined && JSON.stringify(RAW.weeks) === " + JSON.stringify(ORIGINAL)), true, "a refused save changed something");
});

test("BLOCKER: a change of days — previewed by weekday and Monday, saved with what the days were, and no earlier week changes", async () => {
  await openDays();
  // Mon, Tue, Thu, Sat, Sun for five runs, the long run on Sunday.
  await setTicks([0, 1, 3, 5, 6]);
  assert.equal(await ev("!!document.querySelector('#sheetBody .avail-note[role=alert]')"), false, "five days with the long-run day is called a problem");
  await saveThrough();
  const mon = await ev(MON) as string;
  const row = await ev("(() => { const r = [...document.querySelectorAll('#sheetBody .pi-row')].find((x) => x.querySelector('.pi-l').textContent === 'Your running days'); return r ? [r.querySelector('s').textContent, r.querySelector('b').textContent] : null; })()") as string[] | null;
  assert.ok(row, "the preview has no Your running days row");
  assert.deepEqual(row, ["Any day", "Mon, Tue, Thu, Sat and Sun"]);
  assert.equal(await ev("document.getElementById('piDaysFrom').textContent"), "Your new days start on " + await ev("isoWeekday(" + JSON.stringify(mon) + ") + ' ' + runDateLabelIso(" + JSON.stringify(mon) + ")") + ". This week stays as it is.");
  assert.equal(await ev("profile.availDays === undefined"), true, "the days changed before the runner confirmed");
  await ev("document.getElementById('piGo').click()");
  await waitFor("Array.isArray(profile.availDays) && state.screen === 'manage' && !(" + SHEET_UP + ")", 20000, "the save");
  assert.deepEqual(await ev("profile.availDays"), [0, 1, 3, 5, 6]);
  assert.deepEqual(await ev("profile.availDaysWas"), [{ beforeIso: mon, days: null }], "what the days were before the Monday was not stored");
  assert.deepEqual(await ev("JSON.parse(localStorage.getItem('rc_profile_v1')).availDaysWas"), [{ beforeIso: mon, days: null }], "…or not written to the store");
  // NO WEEK BEFORE THE MONDAY CHANGED — and that includes the week in hand.
  assert.equal(await ev(BEFORE), ORIGINAL_BEFORE, "a week before the Monday changed");
  const off = await ev(`(() => { const RUN = new Set(['easy', 'long', 'recovery', 'threshold', 'vo2', 'strides', 'race-specific']); let runs = 0; const bad = [];
    RAW.weeks.forEach((w) => { if (weekMondayOf(w.startDateIso) < ${JSON.stringify(mon)}) return; w.sessions.forEach((s) => { if (!RUN.has(s.type)) return; runs++; if ([0, 1, 3, 5, 6].indexOf(s.dayOfWeek) < 0) bad.push(w.startDateIso + ':' + s.type + '@' + s.dayOfWeek); }); });
    return { runs, bad }; })()`) as { runs: number; bad: string[] };
  assert.ok(off.runs > 30, "too few runs after the Monday to mean anything");
  assert.deepEqual(off.bad, [], "runs on unticked days after the Monday");
  assert.notEqual(await ev("JSON.stringify(RAW.weeks)"), ORIGINAL, "the plan did not change at all");
});

test("BLOCKER: the offers that add a day stop at the ticks, and the move row marks unticked days for a run only", async () => {
  // Five ticks, five runs: no room for a sixth day, though this runner's picker goes higher.
  const ev5 = await ev("(() => { const e = addDayEvidence('build'); return e && [e.daysPerWeek, e.maxDays, Math.max.apply(null, RC.runningDayChoices(dayTrackFor(profile)))]; })()") as number[];
  assert.equal(ev5[1], 5, "the weekly review may offer a day past the ticks: " + JSON.stringify(ev5));
  assert.ok(ev5[2]! > 5, "this runner's picker stops at five anyway, so the cap is not being tested");
  // A run in the first week of the new days: Wednesday and Friday are marked, and can still be picked.
  const mon = await ev(MON) as string;
  const marks = await ev(`(() => { const wi = PLAN.weeks.findIndex((w) => w.startIso === ${JSON.stringify(mon)}); const wk = PLAN.weeks[wi];
    const run = wk.sessions.find((x) => PRIMARY_TYPES[x.type]); openSessionSheet(rawSessionById(wi + 1, run.id), wi + 1);
    const out = { run: [...document.querySelectorAll('#sheetBody [data-moveto]')].map((b) => [b.classList.contains('sd-day-off'), b.disabled, b.getAttribute('aria-label') || '']), note: !!document.getElementById('sdOffNote') };
    const st = wk.sessions.find((x) => x.type === 'strength' || x.type === 'mobility');
    if (st) { openSessionSheet(rawSessionById(wi + 1, st.id), wi + 1); out.other = [...document.querySelectorAll('#sheetBody [data-moveto]')].filter((b) => b.classList.contains('sd-day-off')).length; out.otherNote = !!document.getElementById('sdOffNote'); }
    const i0 = PLAN.weeks.findIndex((w) => w.startIso === weekMondayOf(todayIso())); const w0 = PLAN.weeks[i0]; const r0 = w0 && w0.sessions.find((x) => PRIMARY_TYPES[x.type]);
    if (r0) { openSessionSheet(rawSessionById(i0 + 1, r0.id), i0 + 1); out.now = [...document.querySelectorAll('#sheetBody [data-moveto]')].filter((b) => b.classList.contains('sd-day-off')).length; }
    closeSheet(); return out; })()`) as { run: Array<[boolean, boolean, string]>; note: boolean; other?: number; otherNote?: boolean; now?: number };
  assert.deepEqual(marks.run.map((m) => m[0]), [false, false, true, false, true, false, false], "the unticked days are not the ones marked");
  assert.equal(marks.run[2]![2], "Wednesday, not one of your running days");
  assert.ok(!marks.run[2]![1] && !marks.run[4]![1], "an unticked day cannot be picked — moving there must still be allowed");
  assert.equal(marks.note, true, "the move row does not say what the marks mean");
  assert.equal(marks.other, 0, "strength or stretching is held to the running days");
  assert.equal(marks.otherNote, false);
  assert.equal(marks.now, 0, "this week — still on its old days — marks days as unticked");
});

test("BLOCKER: a second change the same week keeps the one entry, and changing back is the plan it was", async () => {
  const mon = await ev(MON) as string;
  await openDays();
  await setTicks([0, 2, 3, 5, 6]);   // Tue off, Wed on
  await saveThrough();
  await ev("document.getElementById('piGo').click()");
  await waitFor("JSON.stringify(profile.availDays) === '[0,2,3,5,6]' && !(" + SHEET_UP + ")", 20000, "the second save");
  assert.deepEqual(await ev("profile.availDaysWas"), [{ beforeIso: mon, days: null }], "a second change the same week added an entry, or lost the first");
  assert.equal(await ev(BEFORE), ORIGINAL_BEFORE, "a week before the Monday changed on the second change");
  // Back to any day (every tick off): nothing was ever different before the Monday, so nothing is stored.
  await openDays();
  await setTicks([]);
  await saveThrough();
  assert.deepEqual(await ev("(() => { const r = [...document.querySelectorAll('#sheetBody .pi-row')].find((x) => x.querySelector('.pi-l').textContent === 'Your running days'); return r ? [r.querySelector('s').textContent, r.querySelector('b').textContent] : null; })()"), ["Mon, Wed, Thu, Sat and Sun", "Any day"]);
  await ev("document.getElementById('piGo').click()");
  await waitFor("profile.availDays === undefined && !(" + SHEET_UP + ")", 20000, "the third save");
  assert.equal(await ev("profile.availDaysWas === undefined"), true, "changing back left an entry behind");
  assert.equal(await ev("JSON.stringify(RAW.weeks)"), ORIGINAL, "changing back is not the plan it was");
});
