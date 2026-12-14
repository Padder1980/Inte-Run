import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { openBrowser, type Session } from "./share-export-harness.ts";

/**
 * R8a — PLAN SETUP, ONE TAP PER PAGE (PLAN.md Track R, 2026-12-13).
 *
 * Back is a chevron at the top-left beside the progress bar, with a close; ONE full-width Continue sits at the foot with
 * the reassurance line above it; "Why we ask" is one sentence, anything longer behind a "?"; and a new page asks
 * "When do you want to start?" — Today / Tomorrow / Next Monday / Pick a date — each with the weeks to race day of the
 * plan the engine would build from that start.
 *
 * In a real browser, on the real build at 375 x 812, for EVERY page plan setup has (derived from wizStepIds, never listed):
 *   1. the foot holds exactly one button, Continue (Start my plan on the last page), full width, under a reassurance line;
 *      the top row is Back · the bar · close, both 44 px targets, and the first page's Back is out of sight and reach;
 *   2. every reason on screen is ONE sentence (the rest is behind a "?");
 *   3. the start page: each card's weeks are the engine's for that start, the chosen start is the one the plan is SAVED
 *      with (Start my plan, end to end), a picked date redraws the page, a past one is refused;
 *   4. Back goes back one page; close asks before throwing answers away, and leaving changes nothing.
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

test("BLOCKER: every page of plan setup — one Continue under a reassurance line, Back and close at the top, one-sentence reasons", async () => {
  assert.equal(await openAt("safety"), "safety");
  const ids = await ev("wizStepIds()") as string[];
  assert.ok(ids.includes("start"), "plan setup has no start page");
  assert.ok(ids.indexOf("start") > ids.indexOf("schedule") && ids.indexOf("start") < ids.indexOf("summary"), "the start page is not between the week and the summary");
  assert.equal(ids[0], "safety", "safety is no longer the first page");
  for (let i = 0; i < ids.length; i++) {
    await ev("(() => { captureSetupFields(); state.wizStep = " + i + "; render(); return 1; })()");
    const id = await stepNow();
    const r = await ev(`(() => {
      const foot = document.querySelector('#view .wz-foot');
      const btns = foot ? [...foot.querySelectorAll('button')] : [];
      const next = document.getElementById('wizNext');
      const fr = foot && foot.getBoundingClientRect(), nr = next && next.getBoundingClientRect();
      const rs = foot && foot.querySelector('.wz-reassure');
      const top = document.querySelector('#view .wz-top'), hero = document.querySelector('#view .wz-hero');
      const back = document.getElementById('wizBack'), close = document.getElementById('wizClose');
      const box = (e) => { const b = e.getBoundingClientRect(); return [Math.round(b.width), Math.round(b.height)]; };
      // Every reason as shown: a closed "?" shows only its summary's sentence.
      // (Only the reasons: a few engine lines borrow the reason's style — the earliest date, a level note — and are not one.)
      const whys = [...document.querySelectorAll('#view .wz-why')].filter((w) => !w.classList.contains('wz-why-more') && /^Why we ask:/.test(w.textContent))
        .map((w) => w.textContent.replace(/^Why we ask:\\s*/, '').trim());
      const wide = [...document.querySelectorAll('#view *')].filter((e) => e.getBoundingClientRect().right > 376 && getComputedStyle(e).visibility !== 'hidden').length;
      return { n: btns.length, only: btns[0] && btns[0].id, label: next && next.textContent, full: fr && nr ? Math.round(nr.width) >= Math.round(fr.width) - 6 : false,
        reassure: rs ? rs.textContent : '', above: rs && nr ? rs.getBoundingClientRect().bottom <= nr.top + 1 : false,
        topFirst: !!(top && hero && (top.compareDocumentPosition(hero) & Node.DOCUMENT_POSITION_FOLLOWING)),
        inTop: !!(top && back && close && top.contains(back) && top.contains(close) && top.querySelector('.wz-chap')),
        backBox: back ? box(back) : null, closeBox: close ? box(close) : null,
        backSeen: back ? getComputedStyle(back).visibility !== 'hidden' && getComputedStyle(back).pointerEvents !== 'none' : null,
        backAria: back ? back.getAttribute('aria-hidden') : null, whys, wide };
    })()`) as Record<string, unknown>;
    assert.equal(r.n, 1, id + ": the foot holds " + r.n + " buttons, not one Continue");
    assert.equal(r.only, "wizNext", id + ": the foot's one button is not Continue");
    assert.equal(r.label, id === "summary" ? "Start my plan" : "Continue", id + ": the button says " + r.label);
    assert.ok(r.full, id + ": Continue is not full width");
    assert.ok(String(r.reassure).trim().length > 10, id + ": no reassurance line above Continue");
    assert.ok(r.above, id + ": the reassurance line is not above Continue");
    assert.ok(r.topFirst && r.inTop, id + ": Back, the bar and close are not one row above the question");
    for (const [what, b] of [["Back", r.backBox], ["close", r.closeBox]] as const) {
      const [w = 0, h = 0] = (b as number[] | null) || [];
      assert.ok(w >= 44 && h >= 44, id + ": " + what + " is " + w + "x" + h + ", under a 44 px target");
    }
    if (i === 0) {
      assert.equal(r.backSeen, false, "the first page shows a Back with nothing to go back to");
      assert.equal(r.backAria, "true", "the first page's hidden Back is still read out");
    } else assert.equal(r.backSeen, true, id + ": Back is not there");
    for (const w of r.whys as string[]) {
      const body = w.replace(/\?$/, "").replace(/More about why we ask$/, "").trim();
      assert.ok(!/[.!?]\s+\S/.test(body), id + ": a reason runs past one sentence: " + JSON.stringify(body));
    }
    assert.equal(r.wide, 0, id + ": something is wider than 375");
  }
});

test("BLOCKER: a longer reason opens behind its \"?\" and says the rest", async () => {
  await openAt("today");
  const r = await ev(`(() => {
    const d = document.querySelector('#view .wz-why-d'); if (!d) return null;
    const before = d.querySelector('.wz-why-more').checkVisibility();
    d.querySelector('summary').click();
    const more = d.querySelector('.wz-why-more');
    const sum = d.querySelector('summary').getBoundingClientRect();
    return { closed: before, open: d.open, rest: more.textContent, seen: more.checkVisibility(), sumH: sum.height };
  })()`) as { closed: boolean; open: boolean; rest: string; seen: boolean; sumH: number } | null;
  assert.ok(r, "the today page's reason has no \"?\"");
  assert.equal(r.closed, false, "the rest of the reason shows before the \"?\" is tapped");
  assert.equal(r.open, true, "tapping the reason does not open it");
  assert.match(r.rest, /Answer for today/, "the rest of the reason is not behind the \"?\"");
  assert.equal(r.seen, true, "the rest of the reason does not show once opened");
});

test("BLOCKER: the start page — weeks from the engine for each start, and the start chosen is the start saved", async () => {
  assert.equal(await openAt("schedule"), "schedule");
  assert.equal(await ev("!!document.getElementById('s_startdate')"), false, "the week page still asks the start date");
  assert.equal(await openAt("start"), "start");
  const cards = await ev(`[...document.querySelectorAll('#view [data-set="startPick"] .wz-opt')].map((b) => ({ v: b.dataset.v,
    t: b.querySelector('.wz-opt-t').textContent, d: (b.querySelector('.wz-opt-d') || {}).textContent || '' }))`) as Array<{ v: string; t: string; d: string }>;
  const tomorrowIsMonday = await ev("isoAdd(todayIso(), 1).getUTCDay() === 1");
  assert.deepEqual(cards.map((c) => c.t), tomorrowIsMonday ? ["Today", "Tomorrow", "Pick a date"] : ["Today", "Tomorrow", "Next Monday", "Pick a date"],
    "the start cards are not Today, Tomorrow, Next Monday, Pick a date");
  assert.equal(await ev("(document.querySelector('#view [data-set=\"startPick\"] .wz-opt.on') || {}).dataset.v"), "today", "Today is not the start a new page stands on");
  for (const c of cards.filter((x) => x.v !== "pick")) {
    // The weeks the card states are the weeks of the plan the engine builds from that start — the save's own path.
    const want = await ev(`(() => { const o = wizStartOpts().find((x) => x.v === ${JSON.stringify(c.v)});
      const pf = wizPreviewPf({ s_startdate: o.iso }); pf.road = wizRoadFor(pf); const out = applyProfile(pf);
      return { iso: o.iso, weeks: out.plan.summary.totalWeeks || out.plan.weeks.length, day: wizStartDay(o.iso) }; })()`) as { iso: string; weeks: number; day: string };
    assert.ok(want.weeks > 0, c.t + ": the engine built no plan from this start");
    assert.equal(c.d, want.day + " · " + want.weeks + " weeks to race day", c.t + ": the card does not say the engine's weeks for its own start");
  }
  // Tomorrow, through Continue and Start my plan: the plan is SAVED from tomorrow.
  const tomorrow = await ev("isoAdd(todayIso(), 1).toISOString().slice(0, 10)") as string;
  await ev("document.querySelector('#view [data-set=\"startPick\"] [data-v=\"tomorrow\"]').click(); 1");
  await waitFor("document.querySelector('#view [data-v=\"tomorrow\"].on')", 3000, "Tomorrow to light");
  assert.equal(await ev("document.getElementById('s_startdate').value"), tomorrow, "the field the build reads does not hold tomorrow");
  assert.match(await ev("document.getElementById('wizStartMeans').textContent") as string, new RegExp(await ev("isoWeekday(" + JSON.stringify(tomorrow) + ")") as string));
  // R8b: "Set for you" comes between the start page and the summary.
  await ev("document.getElementById('wizNext').click(); 1");
  await waitFor("wizStepIds()[state.wizStep] === 'tuned'", 5000, "Set for you");
  await ev("document.getElementById('wizNext').click(); 1");
  await waitFor("wizStepIds()[state.wizStep] === 'summary'", 5000, "the summary");
  await ev("document.getElementById('wizNext').click(); 1");
  await waitFor("state.screen !== 'wizard'", 8000, "the plan to start");
  assert.equal(await ev("profile.startDateIso"), tomorrow, "the plan was not saved from the start the runner chose");
  await waitFor("document.getElementById('pmGo')", 4000, "Your plan is ready");
  await ev("document.getElementById('pmGo').click(); 1");
  await waitFor("typeof EXTRAS !== 'undefined' && EXTRAS", 3000, "the extras offer after Go to Today");
  await ev("(() => { try { closeExtras(); } catch (e) {} return 1; })()");
});

test("BLOCKER: Pick a date — the box redraws the page, Back keeps the date, and a past date is refused", async () => {
  await openAt("start");
  await ev("document.querySelector('#view [data-set=\"startPick\"] [data-v=\"pick\"]').click(); 1");
  await waitFor("document.getElementById('s_startdate') && document.getElementById('s_startdate').type === 'date'", 3000, "the date box");
  const later = await ev("isoAdd(todayIso(), 10).toISOString().slice(0, 10)") as string;
  await ev("(() => { const f = document.getElementById('s_startdate'); f.value = " + JSON.stringify(later) + "; f.dispatchEvent(new Event('change', { bubbles: true })); return 1; })()");
  await waitFor("document.getElementById('wizStartMeans').textContent.includes(isoWeekday(" + JSON.stringify(later) + "))", 3000, "the page to follow the date");
  assert.match(await ev("document.querySelector('#view [data-v=\"pick\"] .wz-opt-d').textContent") as string, /weeks to race day/, "the picked date's card does not say its weeks");
  // Back to the week page and on again: the date picked is still the start.
  await ev("document.getElementById('wizBack').click(); 1");
  await waitFor("wizStepIds()[state.wizStep] === 'schedule'", 3000, "Back to the week page");
  await ev("document.getElementById('wizNext').click(); 1");
  await waitFor("wizStepIds()[state.wizStep] === 'start'", 3000, "the start page again");
  assert.equal(await ev("document.getElementById('s_startdate').value"), later, "the picked date was lost on Back");
  assert.equal(await ev("draftFromForm().startDateIso"), later, "the plan would not be built from the picked date");
  // A date in the past (typed, or remembered from yesterday) does not pass.
  const past = await ev("isoAdd(todayIso(), -3).toISOString().slice(0, 10)") as string;
  await ev("(() => { const f = document.getElementById('s_startdate'); f.value = " + JSON.stringify(past) + "; f.dispatchEvent(new Event('change', { bubbles: true })); return 1; })()");
  await ev("document.getElementById('wizNext').click(); 1");
  await waitFor("state.wizErr", 3000, "the past date to be refused");
  assert.equal(await stepNow(), "start", "a past start date went through");
});

test("BLOCKER: close asks before answers are lost, Cancel stays, leaving changes nothing; the first page's close just leaves", async () => {
  const before = await ev(PLAN_NOW);
  await openAt("plan");
  await ev("document.getElementById('wizClose').click(); 1");
  await waitFor(SHEET_UP, 3000, "the leave question");
  assert.match(await ev("document.getElementById('sheetBody').textContent") as string, /Leave plan setup\?[\s\S]*answers so far won’t be kept[\s\S]*plan you’re on carries on/);
  await ev("document.getElementById('cfNo').click(); 1");
  await waitFor("!(" + SHEET_UP + ")", 3000, "the question to close");
  assert.equal(await ev("state.screen"), "wizard", "Cancel left plan setup");
  assert.equal(await stepNow(), "plan", "Cancel moved the page");
  await ev("document.getElementById('wizClose').click(); 1");
  await waitFor(SHEET_UP, 3000, "the leave question again");
  await ev("document.getElementById('cfYes').click(); 1");
  await waitFor("state.screen === null", 3000, "out of plan setup");
  assert.equal(await ev(PLAN_NOW), before, "leaving plan setup changed the plan");
  // The first page has nothing to lose: close leaves at once.
  await openAt("safety");
  await ev("document.getElementById('wizClose').click(); 1");
  await waitFor("state.screen === null", 3000, "out of plan setup from the first page");
  assert.equal(await ev(SHEET_UP), false, "the first page's close asked a question");
  // Back goes back exactly one page.
  // R9b: the page before strength is now "Which days can you run?".
  await openAt("strength");
  await ev("document.getElementById('wizBack').click(); 1");
  await waitFor("wizStepIds()[state.wizStep] === 'days'", 3000, "Back to the page before");
  await ev("(() => { state.screen = null; render(); return 1; })()");
});
