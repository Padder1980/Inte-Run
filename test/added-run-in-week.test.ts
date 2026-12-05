import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { openBrowser, type Session } from "./share-export-harness.ts";

/**
 * AN ADDED RUN IS PART OF ITS WEEK, AND FINISHING IT TICKS IT — NOT THE RUN BESIDE IT (owner, 2026-12-05).
 *
 *   "I added a custom run to my plan and it didn't get added to my calendar."
 *   "After completing the custom run (5km), it ticked the 3.1km jog as complete… when adding a custom run, I want it
 *    to be added to the week plan."
 *
 * Measured on the build he was carrying, with a 5 km custom run added to a day holding a 3.2 km run: the Plan's week
 * did not list it, the calendar file did not hold it, and the run coming home from the watch with the custom run's
 * title ticked AND linked the 3.2 km run — ingestWatchRun took the day's first planned session whatever was run.
 * A phone-recorded custom run was marked done nowhere at all (plannedSessionIso finds no plan session for it).
 *
 * ⚠️ THE REAL BUILD IN A REAL BROWSER: the app's own addExtra, watchSessionPayload (the exact title the watch is
 * sent), ingestWatchRun and saveLiveSession, over a generated plan. Run `node web/app.ts` first. Needs headless
 * Chrome, as the share-export gate does.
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
/** The first day the plan holds exactly one run on — the shape of his day (one planned jog, one added run). */
const DAY = `(() => {
  for (const wk of PLAN.weeks.slice(firstShownWeek())) for (let i = 0; i < 7; i++) {
    const iso = isoAdd(wk.startIso, i).toISOString().slice(0, 10);
    if (sessionsForIso(iso).filter((x) => PRIMARY_TYPES[x.type]).length === 1) return { iso: iso, wk: wk.index };
  }
  return null;
})()`;
/** Add a 5 km custom easy run to a day, through the app's own add, and answer what was added. */
const ADD = (iso: string) => `(() => {
  ADD_TARGET = ${JSON.stringify(iso)};
  addExtra({ type: "easy", durMin: 30, distKm: 5, unit: "dist" });
  ADD_TARGET = null;
  const e = EXTRA[EXTRA.length - 1];
  return { id: e.id, title: extraSession(e).title, sent: watchSessionPayload(extraSession(e), ${JSON.stringify(iso)}).title };
})()`;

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
  const { profileSeed } = await import(path);
  s = await openBrowser();
  await s.metrics(375, 812, 1);
  await s.cdp("Emulation.setTimezoneOverride", { timezoneId: "Europe/London" });
  await go("/seed");
  // A runner with a plan, plus two added runs already stored: one from three days ago (part of last week's plan
  // now) and one from ten weeks ago (past the keep window).
  await ev("(() => { localStorage.clear(); " + profileSeed({ daysPerWeek: 6 }) + "; localStorage.setItem('interun_guide_seen', '1');" +
    " const d = (n) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);" +
    " localStorage.setItem('interun_extra_v1', JSON.stringify([{ id: 'x-old3', type: 'easy', durMin: 30, distKm: null, workoutId: null, reps: null, date: d(3) }," +
    " { id: 'x-old70', type: 'easy', durMin: 30, distKm: null, workoutId: null, reps: null, date: d(70) }])); return 1; })()");
  await go("/?v=1");
  await waitFor("typeof addExtra === 'function' && PLAN && PLAN.weeks && PLAN.weeks.length > 0", 20000, "the app to start with a plan");
});
after(() => { try { s && s.close(); } catch (e) {} try { server && server.close(); } catch (e) {} });

test("HIS REPORT: a watch run of the added 5 km run marks THAT run done, and the planned run on the same day stays unticked", async () => {
  const day = await ev(DAY) as { iso: string; wk: number };
  assert.ok(day, "the plan holds no day with one run on it");
  const x = await ev(ADD(day.iso)) as { id: string; title: string; sent: string };
  const planned = await ev("sessionsForIso(" + JSON.stringify(day.iso) + ").filter((x) => PRIMARY_TYPES[x.type])[0].title") as string;
  assert.notEqual(planned, x.title, "the fixture's planned run and added run share a title — the test cannot tell them apart");
  const r = await ev("(() => { const before = Object.keys(state.done).length;" +
    " ingestWatchRun({ id: 'watch-added-1', sec: 1800, distKm: 5.02, title: " + JSON.stringify(x.sent) + ", type: 'easy', dateIso: " + JSON.stringify(day.iso) + " });" +
    " return { ticked: Object.keys(state.done).length - before, link: JSON.parse(localStorage.getItem(LINK_KEY) || '{}')['watch-added-1'] || null," +
    " done: extraDone(extraById(" + JSON.stringify(x.id) + ")) }; })()") as { ticked: number; link: any; done: boolean };
  assert.equal(r.ticked, 0, "the watch run of the added run ticked a planned session (\"" + planned + "\") — his report");
  assert.ok(r.link && r.link.sid === x.id, "the watch run is not linked to the added run: " + JSON.stringify(r.link));
  assert.equal(r.done, true, "the added run is not marked done after its run came home");
});

test("a watch run of the PLANNED session still ticks it; a titled run naming nothing, on a day with an added run, ticks nothing", async () => {
  const day = await ev(DAY) as { iso: string; wk: number };
  const r = await ev("(() => { const iso = " + JSON.stringify(day.iso) + ";" +
    " const p = watchSessionPayload(rawSessionsForIso(iso).filter((x) => PRIMARY_TYPES[x.type])[0], iso);" +
    " const sum = sessionsForIso(iso).filter((x) => PRIMARY_TYPES[x.type])[0];" +
    " const n0 = Object.keys(state.done).length;" +
    " ingestWatchRun({ id: 'watch-nothing-1', sec: 1500, distKm: 4, title: 'A title no session has', type: 'easy', dateIso: iso });" +
    " const n1 = Object.keys(state.done).length;" +
    " ingestWatchRun({ id: 'watch-planned-1', sec: 1200, distKm: 3.2, title: p.title, type: p.type, dateIso: iso });" +
    " const l = JSON.parse(localStorage.getItem(LINK_KEY) || '{}');" +
    " return { nothing: n1 - n0, nothingLink: l['watch-nothing-1'] || null, planned: !!state.done[doneKey(" + day.wk + ", sum)], link: l['watch-planned-1'] || null, sid: sum.id }; })()") as any;
  assert.equal(r.nothing, 0, "a run naming no session of the day ticked one, on a day with an added run");
  assert.equal(r.nothingLink, null, "a run naming no session of the day was linked to one");
  assert.equal(r.planned, true, "a watch run of the planned session no longer ticks it");
  assert.ok(r.link && r.link.sid === r.sid, "a watch run of the planned session is not linked to it");
});

test("a phone-recorded run of an added run marks it done, and ticks no planned session", async () => {
  const r = await ev("(() => { ADD_TARGET = todayIso(); addExtra({ type: 'easy', durMin: 30, distKm: 5, unit: 'dist' }); ADD_TARGET = null;" +
    " const e = EXTRA[EXTRA.length - 1];" +
    " const xs = withGeneratedWarmup(heatApplied(extraSession(e)));" +
    " const n0 = Object.keys(state.done).length;" +
    " LIVE = { session: xs, completedFull: true, mode: 'gps', route: [], splits: [], elevGain: 0," +
    "   summary: { distKm: '5.02', time: '30:00', pace: '5:58', avgPaceSec: 358, sec: 1800, route: [], splits: [], elevGain: 0, type: xs.type, saved: false, meaningful: true } };" +
    " saveLiveSession();" +
    " const rid = LIVE.summary.runId; LIVE = null;" +
    " return { done: extraDone(e), link: JSON.parse(localStorage.getItem(LINK_KEY) || '{}')[rid] || null, id: e.id, ticked: Object.keys(state.done).length - n0 }; })()") as any;
  assert.ok(r.link && r.link.sid === r.id, "the phone run is not linked to the added run it was: " + JSON.stringify(r.link));
  assert.equal(r.done, true, "a finished added run on the phone is marked done nowhere");
  assert.equal(r.ticked, 0, "a phone run of an added run ticked a planned session");
});

test("the added run is in its week, in the calendar file and on the calendar — and once run, its week row is the run", async () => {
  const day = await ev(DAY) as { iso: string; wk: number };
  const x = await ev(ADD(day.iso)) as { id: string; title: string; sent: string };
  const r = await ev("(() => { state.planWeek = " + day.wk + "; const before = weekDetail();" +
    " const ics = buildSessionsIcs();" +
    " ingestWatchRun({ id: 'watch-added-2', sec: 1800, distKm: 5.02, title: " + JSON.stringify(x.sent) + ", type: 'easy', dateIso: " + JSON.stringify(day.iso) + " });" +
    " const e = extraById(" + JSON.stringify(x.id) + ");" +
    " return { inWeek: before.indexOf('data-addopen=\"' + e.id + '\"') >= 0 && before.indexOf(" + JSON.stringify(x.title) + ") >= 0," +
    " inIcs: ics.indexOf('UID:interun-added-' + e.id + '@interun.app') >= 0 && ics.indexOf(" + JSON.stringify(x.title) + ") >= 0," +
    " calDone: calExtraRow(e).indexOf('cal-mark') >= 0, weekRun: weekDetail().indexOf('data-pbrun=\"watch-added-2\"') >= 0 }; })()") as any;
  assert.equal(r.inWeek, true, "the Plan's week does not list the added run — \"I want it to be added to the week plan\"");
  assert.equal(r.inIcs, true, "the calendar file does not hold the added run — \"it didn't get added to my calendar\"");
  assert.equal(r.calDone, true, "the calendar does not mark the run-and-done added run");
  assert.equal(r.weekRun, true, "once run, the added run's week row does not open the run");
  // Reachability: the week row is opened by the handler Today's card and the calendar use, wired in wire().
  const src = PAGE.toString("utf8");
  assert.ok(/querySelectorAll\("\[data-addopen\]"\)\.forEach/.test(src), "nothing wires data-addopen");
});

test("an added run stays in its week after its day (eight weeks), and an older one is pruned", async () => {
  const r = await ev("({ kept: !!extraById('x-old3'), pruned: !extraById('x-old70') })") as { kept: boolean; pruned: boolean };
  assert.equal(r.kept, true, "an added run from three days ago was dropped — it leaves the week it was run in");
  assert.equal(r.pruned, true, "an added run from ten weeks ago was kept for ever");
});
