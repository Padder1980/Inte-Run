import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { openBrowser, type Session } from "./share-export-harness.ts";

/**
 * R6 — MANAGE PLAN IS A PAGE THAT HOLDS THE TRAINING ANSWERS (PLAN.md Track R, 2026-12-11).
 *
 * The owner: "Training preferences should leave the Profile and live in Manage plan." The plan's own answers (goal,
 * level and fitness, days, the three dials, strength, coming back) were rows on the Profile; they are rows on a Manage
 * plan PAGE now, each opening one question in the scoped editor and coming back to the page.
 *
 * In a real browser, on the real build at 375 x 812, because every claim here is about what is on screen:
 *   1. every control of the form is shown by EXACTLY ONE topic, and every topic is opened from Manage plan or from the
 *      Profile — derived from the form's own controls and from SETUP_TOPICS, never listed here. A training answer the
 *      old Profile could change and Manage plan cannot would be a control whose topic neither page opens.
 *   2. a row shows what is set, opens its question OVER the page (the sheet is above #view), and a save comes back to
 *      Manage plan through the one commit path with the new value on the row;
 *   3. Pause, opened from the page, leaves the runner on the page with the break listed.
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
  // A regular runner on five days, so all three dials are on offer.
  await ev(profileSeed({ daysPerWeek: 5, volKm: 40 }));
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

test("BLOCKER: Manage plan is a page with its four groups, reached from the Plan tile and from the Profile, and back goes to the Plan", async () => {
  await openManage();
  assert.equal(await ev(SHEET_UP + " ? 1 : 0"), 0, "Manage plan still opens as a sheet");
  assert.deepEqual(await ev("[...document.querySelectorAll('#view .mg .pf-sec > span')].map((n) => n.textContent)"),
    ["Your goal", "Your training", "Life happens", "Plans"]);
  assert.equal(await ev("document.getElementById('topTitle').textContent"), "Manage plan");
  // Every row says something under its name (the current value, or what the row is for), and nothing runs off the screen.
  const rows = await ev("[...document.querySelectorAll('#view .mg [data-mp]')].map((b) => ({ id: b.dataset.mp, sub: b.querySelector('.mp-s').textContent.trim(), right: Math.round(b.getBoundingClientRect().right) }))") as { id: string; sub: string; right: number }[];
  for (const r of rows) { assert.ok(r.sub.length > 3, "the " + r.id + " row shows nothing under its name"); assert.ok(r.right <= 375, "the " + r.id + " row runs off the screen"); }
  assert.equal(await ev("document.documentElement.scrollWidth <= 375 && document.getElementById('view').scrollWidth <= document.getElementById('view').clientWidth + 1"), true, "the page scrolls sideways");
  // Back to the Plan.
  await ev("document.getElementById('mgBack').click()");
  await waitFor("state.screen === null && state.tab === 'plan'", 3000, "back to the Plan");
  // And the Profile leads here, with no training row of its own.
  await ev("document.getElementById('profileBtn').click()");
  await waitFor("state.screen === 'profile'", 3000, "the Profile");
  const actions = await ev("[...document.querySelectorAll('#view [data-pf]')].map((b) => b.dataset.pf)") as string[];
  const manageTopics = await ev("MANAGE_TOPICS") as string[];
  for (const t of manageTopics) assert.ok(!actions.includes("setup:" + t), "the Profile still has a row for the training topic " + t);
  await ev("document.querySelector('#view [data-pf=\"manage\"]').click()");
  await waitFor("state.screen === 'manage'", 3000, "Manage plan from the Profile");
});

test("BLOCKER: every control of the form is shown by exactly one topic, and every topic is opened from Manage plan or the Profile", async () => {
  await openManage();
  const topics = await ev("Object.keys(SETUP_TOPICS)") as string[];
  const manageTopics = await ev("MANAGE_TOPICS") as string[];
  const rowIds = await ev("[...document.querySelectorAll('#view .mg [data-mp]')].map((b) => b.dataset.mp)") as string[];
  for (const t of manageTopics) {
    assert.ok(topics.includes(t), "MANAGE_TOPICS names " + t + ", which is not a topic");
    assert.ok(rowIds.includes(t), "Manage plan has no row for its topic " + t);
  }
  await ev("document.getElementById('profileBtn').click()");
  await waitFor("state.screen === 'profile'", 3000, "the Profile");
  const profTopics = [...new Set((await ev("[...document.querySelectorAll('#view [data-pf]')].map((b) => b.dataset.pf)") as string[])
    .filter((a) => a.indexOf("setup:") === 0).map((a) => a.slice(6)))];
  for (const t of topics) {
    const n = (manageTopics.includes(t) ? 1 : 0) + (profTopics.includes(t) ? 1 : 0);
    assert.equal(n, 1, "the topic " + t + " is opened from " + n + " pages; each belongs to exactly one of Manage plan and the Profile");
  }
  // Open each topic and read which of the form's controls it leaves showing (not under a .setup-off).
  const seen: Record<string, string[]> = {};
  let all: string[] = [];
  for (const t of topics) {
    await ev("(() => { closeSheet(); openProfileEdit(" + JSON.stringify(t) + "); return 1; })()");
    await waitFor(SHEET_UP + " && state.setupFocus === " + JSON.stringify(t), 3000, "the " + t + " question");
    const r = await ev(`(() => {
      const body = document.getElementById("sheetBody");
      const key = (n) => n.id || ("set:" + n.getAttribute("data-set"));
      const nodes = [...body.querySelectorAll('input[id], select[id], textarea[id], [data-set]')].filter((n) => !n.closest("#setupFocusHead"));
      return { all: nodes.map(key), shown: nodes.filter((n) => !n.closest(".setup-off")).map(key),
        // What the runner can actually see and use: at least one control or one line of explanation.
        visible: [...body.querySelectorAll(".setup-card:not(.setup-off) .q, .setup-card:not(.setup-off) .q-hint, #goalCard:not(.setup-off) .q, .setup-card:not(.setup-off) .coach-pick, .setup-card:not(.setup-off) button, .setup-card:not(.setup-off) input")].filter((n) => n.getClientRects().length).length,
        title: (document.querySelector("#setupFocusHead .ui-hero-t") || {}).textContent || "" };
    })()`) as { all: string[]; shown: string[]; visible: number; title: string };
    seen[t] = r.shown;
    if (r.all.length > all.length) all = r.all;
    assert.ok(r.title.length > 2, "the " + t + " sheet does not say what it is editing");
    assert.ok(r.visible > 0, "the " + t + " sheet opens with nothing in it");
  }
  await ev("closeSheet()");
  assert.ok(all.length >= 20, "only " + all.length + " controls were found in the form, so this sweep is not sweeping");
  const wrong = [...new Set(all)].map((k) => ({ k, by: topics.filter((t) => seen[t]!.includes(k)) })).filter((x) => x.by.length !== 1)
    .map((x) => x.k + " (" + (x.by.length ? x.by.join(" and ") : "no topic") + ")");
  assert.deepEqual(wrong, [], "each control of the form must be shown by exactly one row's question: " + wrong.join(", "));
  // And the split is the owner's: the Profile keeps the person (name, photo, age, sex, why, the voice), nothing else.
  for (const k of ["s_age", "s_sex", "s_name"]) assert.ok(seen.you!.includes(k), k + " is not with the Profile's About you");
  for (const t of manageTopics) for (const k of ["s_age", "s_sex", "s_name"]) assert.ok(!seen[t]!.includes(k), "Manage plan's " + t + " shows " + k);
});

test("BLOCKER: a training row opens ONE question over the page, and saving it comes back to Manage plan with the new value", async () => {
  await openManage();
  const before = await ev("({ days: profile.daysPerWeek, sub: document.querySelector('#view [data-mp=\"days\"] .mp-s').textContent, race: profile.raceDate, target: profile.targetS, growth: profile.volGrowth || '' })") as { days: number; sub: string; race: string; target: number; growth: string };
  assert.equal(before.days, 5);
  assert.match(before.sub, /^5 days a week · long run Sunday$/);
  await ev("document.querySelector('#view [data-mp=\"days\"]').click()");
  await waitFor(SHEET_UP + " && state.setupFocus === 'days'", 3000, "the days question");
  assert.equal(await ev("state.screen"), "manage", "the question replaced the page instead of opening over it");
  // The sheet is drawn above the page: the point in the middle of it belongs to the sheet.
  assert.equal(await ev("(() => { const n = document.elementFromPoint(187, 600); return !!(n && n.closest('#sheetOv')); })()"), true, "the question opened behind the page");
  // Only its own questions: the days, the long-run day, which days (R9c) and the start date. Not the dials, strength or the goal.
  const shown = await ev("[...document.querySelectorAll('#sheetBody .q')].filter((q) => q.getClientRects().length).map((q) => q.id || (q.querySelector('label') || {}).textContent)") as string[];
  assert.equal(shown.length, 4, "the days sheet shows " + shown.length + " questions: " + shown.join(" | "));
  assert.ok(shown.includes("availQ"), "the days sheet has no tick list: " + shown.join(" | "));
  assert.equal(await ev("[...document.querySelectorAll('#sheetBody .sec-head')].filter((n) => n.getClientRects().length).length"), 0, "the form's own section title shows above the one question");
  await ev("document.querySelector('#sheetBody [data-set=\"days\"] [data-v=\"6\"]').click()");
  await ev("document.getElementById('saveProfile').click()");
  await waitFor("document.getElementById('piGo')", 5000, "What this does to your plan");
  assert.equal(await ev("profile.daysPerWeek"), 5, "the plan changed before the runner confirmed");
  await ev("document.getElementById('piGo').click()");
  await waitFor("profile.daysPerWeek === 6 && state.screen === 'manage' && !(" + SHEET_UP + ") && document.querySelector('#view [data-mp=\"days\"]')", 20000, "the save to come back to Manage plan");
  const after = await ev("({ sub: document.querySelector('#view [data-mp=\"days\"] .mp-s').textContent, race: profile.raceDate, target: profile.targetS, growth: profile.volGrowth || '', focus: state.setupFocus, weeks: PLAN.weeks.length, stored: JSON.parse(localStorage.getItem('rc_profile_v1')).daysPerWeek })") as { sub: string; race: string; target: number; growth: string; focus: unknown; weeks: number; stored: number };
  assert.match(after.sub, /^6 days a week/, "the row still shows the old answer: " + after.sub);
  assert.equal(after.stored, 6, "the answer was not stored");
  assert.equal(after.race, before.race, "saving the days moved race day");
  assert.equal(after.target, before.target, "saving the days changed the target");
  assert.equal(after.focus, null, "the edit focus outlived the save");
  assert.ok(after.weeks > 0);
});

test("the dials row says only what this runner is offered, and a break booked from the page is listed on the page", async () => {
  await openManage();
  const sub = await ev("document.querySelector('#view [data-mp=\"builds\"] .mp-s').textContent") as string;
  assert.match(sub, /^Grows about a fifth · Balanced hard days$/, "the dials row reads: " + sub);
  // On four days the hard-days dial is closed (hardDialWhy), so the row must not print it.
  assert.equal(await ev("(() => { const keep = profile.daysPerWeek; profile.daysPerWeek = 4; const v = manageBuildsValue(); profile.daysPerWeek = keep; return v; })()"), "Grows about a fifth");
  assert.equal(await ev("(() => { const k = [profile.daysPerWeek, profile.volKm]; profile.daysPerWeek = 4; profile.volKm = 0; const v = manageBuildsValue(); profile.daysPerWeek = k[0]; profile.volKm = k[1]; return v; })()"), "Set by your plan for now");
  await ev("document.querySelector('#view [data-mp=\"pause\"]').click()");
  await waitFor(SHEET_UP + " && document.querySelector('#sheetBody [data-pauseopt]')", 3000, "the pause sheet");
  await ev("document.querySelector('#sheetBody [data-pauseopt]').click()");
  await waitFor("state.screen === 'manage' && !(" + SHEET_UP + ") && document.querySelector('#view .mg .pb-row')", 20000, "the pause to be listed on Manage plan");
  assert.match(await ev("document.querySelector('#view .mg .pb-row .pb-t').textContent") as string, /Paused/);
});
