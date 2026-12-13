import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { openBrowser, type Session } from "./share-export-harness.ts";

/**
 * R8b — PLAN SETUP: SET FOR YOU, THE READ-BACK, AND "YOUR PLAN IS READY" (PLAN.md Track R, 2026-12-13).
 *
 *   1. "Set for you" shows the three dials of How it builds as the app has set them, each with its reason in words, every
 *      figure the runner's own or the engine's; Edit opens the SAME controls Manage plan's How it builds opens (one
 *      component, two ways in), and what is picked there is what the plan is saved with.
 *   2. "Your plan is nearly ready" reads every answer back as a sentence made from the profile the save stores — the
 *      sentences shown ARE wizReadBack(the saved profile) — and no number in them is one the runner or engine did not give.
 *   3. A plan that cannot be built says so: never 0 weeks or 0 km (Road Map pc-wizard-summary-zero).
 *   4. Start my plan → the plan moment ends on "Your plan is ready" with the race-time estimate the stickers show
 *      (stickerFacts, the one set of facts) → Go to Today → Today, and only then the extras offer.
 *
 * In a real browser, on the real build, at 375 x 812.
 */
const PAGE = readFileSync(new URL("../web/app.html", import.meta.url));
const SRC = PAGE.toString("utf8");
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
/** An ISO date this many days from the page's today, worked out in the page. */
const isoPlus = (days: number) => "__ISO" + days;
const stepNow = () => ev("wizStepIds()[state.wizStep]") as Promise<string>;
/** The digit runs in a text, with distance names (5K, 10K) left out: they are names, not figures. */
const figures = (t: string) => (t.replace(/\b\d+K\b/g, "").match(/\d+(?::\d\d)*/g) || []);

/**
 * Plan setup opened on the page named, with a regular adult's answers: a half marathon on a typed date 26 weeks out, five
 * days a week, 25 km a week now. Extra draft answers and captured fields can be given.
 */
const openAt = (step: string, draftOver: Record<string, string> = {}, fieldsOver: Record<string, string> = {}) => ev("(() => { closeSheet(); startWizard();" +
  " Object.assign(draft, { status: 'regular', canrun: '30', runswk: '3-4', years: '1-3', amb: 'half', ambwhen: '1y', returning: '0'," +
  "   fitsrc: 'recent', recdist: '5k', goalkind: 'race', raceManual: '1', days: '5', strength: '0', wizRemind: '0' }, " + JSON.stringify(draftOver) + ");" +
  " draft.__f = Object.assign({ s_age: '34', s_rectime: '25:30', s_volume: '25', s_dist: 'half', s_target: '1:55:00'," +
  "   s_date: isoAdd(todayIso(), 26 * 7).toISOString().slice(0, 10) }, " + JSON.stringify(fieldsOver) + ");" +
  " Object.keys(draft.__f).forEach((k) => { const m = /^__ISO(-?\\d+)$/.exec(draft.__f[k]); if (m) draft.__f[k] = isoAdd(todayIso(), Number(m[1])).toISOString().slice(0, 10); });" +
  " wizApplyDreamSuggestion(); draft.goalkind = 'race';" +
  " const ids = wizStepIds(); const i = ids.indexOf(" + JSON.stringify(step) + "); if (i < 0) return 'no ' + ids.join(',');" +
  " state.wizStep = i; render(); return ids[state.wizStep]; })()");
const rows = () => ev("[...document.querySelectorAll('#view .wz-set-row')].map((r) => ({ k: r.dataset.dial, v: r.querySelector('.wz-set-v').textContent, why: r.querySelector('.wz-set-why').textContent }))") as
  Promise<Array<{ k: string; v: string; why: string }>>;
/** The How it builds controls a door shows: each visible question's id, its answers, and the long-run select's presence. */
const CONTROLS = (scope: string) => `[...document.querySelectorAll(${JSON.stringify(scope)} + ' .q')].filter((q) => q.checkVisibility() && ['hardQ', 'growthQ', 'longMaxQ'].includes(q.id))
  .map((q) => q.id + ':' + [...q.querySelectorAll('[data-v], select option')].map((b) => b.dataset.v != null ? b.dataset.v : 'opt').filter((v, i, a) => v !== 'opt' || a.indexOf('opt') === i).join(','))`;
/** Finish a Start my plan: Go to Today on the ready card, then the extras offer that follows it is closed. */
const leaveReady = async () => {
  await waitFor("document.getElementById('pmGo')", 4000, "Your plan is ready");
  await ev("document.getElementById('pmGo').click(); 1");
  await waitFor("typeof EXTRAS !== 'undefined' && EXTRAS", 3000, "the extras offer after Go to Today");
  await ev("(() => { try { closeExtras(); } catch (e) {} return 1; })()");
  await waitFor("!document.getElementById('pmoment')", 3000, "the plan moment to leave");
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
  await waitFor("typeof viewWizard === 'function' && !document.getElementById('splash')", 15000, "the app to start on the seeded runner");
  await ev("(() => { const w = document.getElementById('welcomeback'); if (w) w.click(); return 1; })()");
  await waitFor("!document.getElementById('welcomeback')", 8000, "the welcome-back to leave");
});
after(() => { try { s && s.close(); } catch (e) {} try { server && server.close(); } catch (e) {} });

test("BLOCKER: How it builds is ONE component — each control is drawn once, by buildsQsHtml, which both doors call", () => {
  // Strip comments first: they quote the markup guards forbid.
  const code = SRC.replace(/^\s*\/\/.*$/gm, "");
  for (const [what, re] of [["the hard-days answers", /seg\("hard", HARD_OPTS/g], ["the growth answers", /seg\("growth", GROWTH_OPTS/g],
    ["the long-run select", /id="s_longmax"/g]] as Array<[string, RegExp]>) {
    assert.equal((code.match(re) || []).length, 1, what + " are drawn in more than one place — a second copy of How it builds");
  }
  assert.equal((code.match(/buildsQsHtml\((p|pf)\) \+/g) || []).length, 2, "How it builds is not drawn by both doors (Manage plan's form and Set for you)");
});

test("BLOCKER: Set for you — three dials as set, each reason true; Edit opens Manage plan's own controls; the choice is saved", async () => {
  // A 10K at 40 km a week: a plan that keeps shorter long runs, so the long-run dial has real choices.
  assert.equal(await openAt("tuned", { amb: "10k" }, { s_dist: "10k", s_target: "50:00", s_volume: "40" }), "tuned");
  const r0 = await rows();
  assert.deepEqual(r0.map((r) => r.k), ["growth", "hard", "long"], "Set for you is not the three dials");
  // As the app set them, and why — every figure is the runner's 40 km, the engine's biggest week or the engine's longest run.
  const eng = await ev(`(() => { const b = wizBuilt(); const r = longMaxRange(b.pf);
    return { peak: Math.round(b.out.plan.summary.peakKm), max: r.maxMinutes, choices: r.choices }; })()`) as { peak: number; max: number; choices: number[] };
  const hm = (m: number) => (m >= 60 ? Math.floor(m / 60) + " h" + (m % 60 ? " " + (m % 60) + " min" : "") : m + " min");
  assert.equal(r0[0]!.v, "About a fifth");
  assert.equal(r0[0]!.why, "The usual amount. Your biggest week is " + eng.peak + " km, from the 40 km you run now.");
  assert.equal(r0[1]!.v, "Balanced");
  assert.match(r0[1]!.why, /^The usual\. At most one hard session a week in your base weeks, and up to two once your build starts\.$/);
  assert.equal(r0[2]!.v, "No limit");
  assert.equal(r0[2]!.why, "Your longest run is about " + hm(eng.max) + ". You can set a limit if your week can’t fit that.");
  const given = new Set(["40", String(eng.peak), ...figures(hm(eng.max))]);
  for (const r of r0) for (const f of figures(r.v + " " + r.why)) assert.ok(given.has(f), r.k + ": " + f + " is a figure nobody gave (" + r.why + ")");
  assert.ok(eng.choices.length > 0, "this runner's plan offers no long-run limit, so the test cannot pick one");

  // Edit: the same controls as Manage plan's door — the same questions with the same answers.
  await ev("document.getElementById('wizTuneEdit').click(); 1");
  await waitFor("document.querySelector('#view .wz-set-ed #hardQ')", 3000, "the How it builds controls");
  const wiz = await ev(CONTROLS("#view .wz-set-ed")) as string[];
  assert.deepEqual(wiz.map((x) => x.split(":")[0]), ["hardQ", "growthQ", "longMaxQ"], "Edit does not open the three dials");
  // Challenging, and the shortest long-run limit this plan keeps: each row follows, and Start my plan saves both.
  await ev("document.querySelector('#view [data-set=\"hard\"] [data-v=\"challenging\"]').click(); 1");
  await waitFor("[...document.querySelectorAll('#view .wz-set-row')].some((r) => r.dataset.dial === 'hard' && r.querySelector('.wz-set-v').textContent === 'Challenging')", 3000, "the hard-days row to follow");
  // The limits on offer NOW (Challenging changed the plan, and the choices are asked of it): the shortest of them.
  const lim = await ev("Number([...document.getElementById('s_longmax').options].map((o) => o.value).find((v) => v !== '0'))") as number;
  assert.ok(lim > 0, "the long-run question offers no limit after Challenging");
  await ev("(() => { const f = document.getElementById('s_longmax'); f.value = '" + lim + "'; f.dispatchEvent(new Event('change', { bubbles: true })); return 1; })()");
  await waitFor("[...document.querySelectorAll('#view .wz-set-row')].some((r) => r.dataset.dial === 'long' && r.querySelector('.wz-set-v').textContent === " + JSON.stringify("Up to " + hm(lim)) + ")", 4000, "the long-run row to follow");
  const r1 = await rows();
  assert.match(r1[1]!.why, /^Your choice\. /, "a dial the runner changed is still called the usual");
  assert.equal(await ev("document.getElementById('wizTuneEdit').textContent"), "Done");
  await ev("document.getElementById('wizTuneEdit').click(); 1");
  await waitFor("!document.querySelector('#view .wz-set-ed')", 3000, "Done to fold the controls");
  await ev("document.getElementById('wizNext').click(); 1");
  await waitFor("wizStepIds()[state.wizStep] === 'summary'", 5000, "the summary");
  const dials = await ev("(document.querySelector('#view .wz-rb [data-rb=\"dials\"]') || {}).textContent") as string;
  assert.equal(dials, "How it builds: your running grows about a fifth, challenging hard days, long runs of up to " + hm(lim) + ".");
  await ev("document.getElementById('wizNext').click(); 1");
  await waitFor("state.screen !== 'wizard'", 8000, "the plan to start");
  assert.deepEqual(await ev("[profile.hardDays, profile.longMax, profile.volGrowth]"), ["challenging", lim, "progressive"], "the plan was not saved with the dials as set");
  await leaveReady();
  // Manage plan's door, on the plan just saved: the same questions with the same answers as Set for you's Edit.
  await ev("(() => { openProfileEdit('builds'); return 1; })()");
  await waitFor("document.getElementById('sheetOv').classList.contains('on') && document.querySelector('#sheetBody #hardQ')", 4000, "Manage plan's How it builds");
  const manage = await ev(CONTROLS("#sheetBody")) as string[];
  assert.deepEqual(manage, wiz, "Set for you's Edit and Manage plan's How it builds are not the same controls");
  await ev("closeSheet(); 1");
});

test("BLOCKER: the read-back — every sentence is the saved profile's, and no number in it is one nobody gave", async () => {
  assert.equal(await openAt("summary", { returning: "injury", strength: "2", wizRemind: "1", amb: "faster", ambdist: "half" },
    { s_remindtime: "07:30", s_ambtime: "1:49:59" }), "summary");
  const items = await ev("[...document.querySelectorAll('#view .wz-rb li')].map((li) => ({ k: li.dataset.rb, t: li.textContent }))") as Array<{ k: string; t: string }>;
  const keys = items.map((x) => x.k);
  for (const k of ["status", "recentTimeS", "volKm", "raceDate", "targetS", "daysPerWeek", "strengthDays", "startDateIso", "returning", "dials", "remind", "ambition"]) {
    assert.ok(keys.includes(k), "the read-back says nothing about " + k + ": " + keys.join(","));
  }
  // Each sentence names a stored answer, and every figure in it is that profile's own, as the app writes it.
  const pf = await ev("(() => { const p = wizBuilt().pf; return Object.assign({}, p, { road: null }); })()") as Record<string, any>;
  for (const x of items) assert.ok(x.k === "dials" || x.k === "remind" || Object.prototype.hasOwnProperty.call(pf, x.k), x.k + " is not a stored answer");
  const given = new Set(await ev(`(() => { const p = wizBuilt().pf; return [fmtTimeFull(p.recentTimeS), fmtTimeFull(p.targetS), String(p.volKm), String(dayAnswerOf(p)),
    String(p.strengthDays), wizDateLabel(p.raceDate), wizDateLabel(p.startDateIso), '07:30', fmtTimeFull(p.ambition.timeS)].join(' ').match(/\\d+(?::\\d\\d)*/g); })()`) as string[]);
  for (const x of items) for (const f of figures(x.t)) assert.ok(given.has(f), "'" + f + "' in \"" + x.t + "\" is not a stored answer");
  assert.equal(items.find((x) => x.k === "volKm")!.t, "You run about 25 km a week now.");
  assert.equal(items.find((x) => x.k === "remind")!.t, "Training-day reminders at 07:30.");
  // The tiles are the engine's: weeks, the plan's whole distance, its biggest week.
  const tiles = await ev("[...document.querySelectorAll('#view .wz-sum-tile')].map((t) => t.querySelector('.wz-sum-n').textContent + ' ' + t.querySelector('.wz-sum-l').textContent)") as string[];
  const want = await ev(`(() => { const o = wizBuilt().out; const sm = o.plan.summary;
    return [(sm.structuredWeeks || sm.totalWeeks) + ' weeks', Math.round(o.plan.weeks.reduce((a, w) => a + (Number(w.distanceKm) || 0), 0)) + ' km in total', Math.round(sm.peakKm) + ' km, biggest week']; })()`) as string[];
  assert.deepEqual(tiles, want, "the summary's figures are not the engine's");
  // A changed answer changes its sentence (it is read, not remembered).
  await ev("(() => { draft.__f.s_volume = '32'; render(); return 1; })()");
  await waitFor("document.querySelector('#view .wz-rb [data-rb=\"volKm\"]').textContent === 'You run about 32 km a week now.'", 3000, "the read-back to follow a changed answer");
  // Reminders left as the schedule page shows them (On, never tapped) are on — in the read-back AND in the save.
  await ev("(() => { delete draft.wizRemind; REMIND.enabled = false; render(); return 1; })()");
  await waitFor("document.querySelector('#view .wz-rb [data-rb=\"remind\"]').textContent === 'Training-day reminders at 07:30.'", 3000, "untouched reminders read back as on");
  // And what was read back is what is saved: the sentences ARE the saved profile's.
  const shown = await ev("[...document.querySelectorAll('#view .wz-rb li')].map((li) => li.textContent)") as string[];
  await ev("document.getElementById('wizNext').click(); 1");
  await waitFor("state.screen !== 'wizard'", 8000, "the plan to start");
  assert.deepEqual(await ev("wizReadBack(profile, REMIND.enabled ? REMIND.time : '').map((x) => x.t)"), shown, "the read-back is not the profile the plan was saved with");
  assert.deepEqual(await ev("[REMIND.enabled, REMIND.time]"), [true, "07:30"], "the reminders read back were not saved");
  await leaveReady();
});

test("BLOCKER: a summary whose plan cannot be built says so — never 0 weeks or 0 km (pc-wizard-summary-zero)", async () => {
  // Answers that make no profile: a start after race day (the save refuses them with its own reason).
  assert.equal(await openAt("summary", {}, { s_startdate: isoPlus(30 * 7) }), "summary");
  const noTiles = async (why: RegExp) => {
    assert.equal(await ev("document.querySelectorAll('#view .wz-sum-tile').length"), 0, "an unbuilt plan still shows figures");
    assert.match(await ev("(document.querySelector('#view .wz-sum-fail[role=\"alert\"]') || {}).textContent || ''") as string, why);
    assert.doesNotMatch(await ev("document.querySelector('#view .wz-summary').textContent") as string, /\b0 (weeks|km|runs)\b/);
  };
  await noTiles(/We can’t build this plan yet\. Your start date needs to be before your race date\./);
  // A profile the engine refuses (the real applyProfile made to throw, as it does for a goal it cannot plan).
  await ev("(() => { window.__ap = applyProfile; window.applyProfile = () => { throw new Error('no plan'); }; draft.__f.s_startdate = todayIso(); WIZ_MEMO = {}; render(); return 1; })()");
  try {
    assert.equal(await ev("!!wizBuilt().pf && !wizBuilt().out"), true, "the stand-in did not stop the build");
    await noTiles(/We can’t build this plan yet\. Your race may be too close/);
  } finally { await ev("(() => { window.applyProfile = window.__ap; WIZ_MEMO = {}; return 1; })()"); }
  await ev("(() => { state.screen = null; render(); return 1; })()");
});

test("BLOCKER: Start my plan — the moment ends on Your plan is ready with the stickers' estimate; Go to Today, then the extras", async () => {
  assert.equal(await openAt("summary"), "summary");
  await ev("localStorage.removeItem('interun_guide_seen'); 1");
  await ev("document.getElementById('wizNext').click(); 1");
  await waitFor("document.querySelector('#pmoment .pm-ready')", 5000, "Your plan is ready");
  assert.deepEqual(await ev("[state.screen, state.tab]"), [null, "today"], "Today is not under the ready card");
  const card = await ev(`(() => { const c = document.querySelector('#pmoment .pm-ready');
    return { name: c.querySelector('.pm-name').textContent, n: [...c.querySelectorAll('.pm-est-n')].map((x) => x.textContent), v: c.querySelector('.pm-est-v').textContent }; })()`) as { name: string; n: string[]; v: string };
  const f = await ev("(() => { const f = stickerFacts(); return { name: f.name, est: f.est }; })()") as { name: string; est: { now: string; goal: string; verdict: string; left: number } };
  assert.ok(f.est && f.est.now, "this plan has no estimate, so the test proves nothing");
  assert.equal(card.name, f.name, "the ready card's name is not the plan's");
  assert.deepEqual(card.n, [f.est.now, f.est.goal], "the ready card's estimate is not the one the stickers show");
  assert.equal(card.v, f.est.verdict.charAt(0).toUpperCase() + f.est.verdict.slice(1) + " · race day in " + f.est.left + " weeks");
  // Nothing opens under it: Today's own first-visit guide waits (it is unseen now), and so does the extras offer.
  await sleep(1200);
  assert.deepEqual(await ev("[!!GUIDE, !!EXTRAS]"), [false, false], "a pop-up opened under the ready card");
  const box = await ev("(() => { const r = document.getElementById('pmGo').getBoundingClientRect(); return { h: r.height, w: r.width, top: document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) === document.getElementById('pmGo') }; })()") as { h: number; w: number; top: boolean };
  assert.ok(box.h >= 44 && box.top, "Go to Today is not a 44 px target on top: " + JSON.stringify(box));
  await ev("document.getElementById('pmGo').click(); 1");
  await waitFor("!document.getElementById('pmoment') && EXTRAS", 3000, "Today and the extras offer");
  await ev("(() => { try { closeExtras(); } catch (e) {} localStorage.setItem('interun_guide_seen', '1'); try { if (GUIDE) closeGuide(); } catch (e) {} return 1; })()");
});
