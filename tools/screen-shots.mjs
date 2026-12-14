// Any screen of the app at 375 x 812, in light AND dark (PLAN.md Track R, R2 item 1).
//
// "Premium design, always" (CLAUDE.md) asks for every screen to be LOOKED AT, at phone size, in both themes, before it
// is called done. Until this tool nothing in the repo did that: each stage wrote a scratch script and threw it away.
//
//   node tools/screen-shots.mjs --list                       # the scenes this file knows
//   node tools/screen-shots.mjs race-popular race-sheet      # named scenes, light and dark each
//   node tools/screen-shots.mjs --all                        # every scene
//   node tools/screen-shots.mjs --scenes my-scenes.mjs       # a stage's own scenes (default export: an array)
//   node tools/screen-shots.mjs --seed sam --name profile --js "document.getElementById('profileBtn').click()"
//
//   --out DIR        where the pictures go (default screen-shots/, which git ignores)
//   --themes a,b     light,dark by default
//   --date ISO       freeze the page's clock on this day at 07:10 (a list of races depends on today)
//   --dpr N          pixel density (default 2: 750 x 1624 pictures)
//   --size WxH       another screen size (default 375x812)
//   --full           the whole scrolled page, not just the first screen
//
// ⚠️ HEADLESS CHROME OVER CDP, ON openBrowser() (test/share-export-harness.ts), the browser the export gate and the
// screen-tours test already use: one way of getting the app into a browser. Chrome runs on a throwaway profile in the
// temp folder, so nothing a runner has stored anywhere is read or written.
// ⚠️ IT SERVES docs/index.html ITSELF, on a port the system picks. A leftover server on a known port serves an OLD
// build without saying so (CLAUDE.md), and a stored practice profile lives under a known port (localhost:8777 was
// overwritten by a helper on 2026-12-03). Everything except the page and the seeding page is a 404, sw.js included,
// so no service worker can serve yesterday's build either.
// ⚠️ THE STORE IS SEEDED ON A BLANK PAGE OF THE SAME ORIGIN, BEFORE THE APP FIRST LOADS, so the app never launches on
// somebody else's state: the theme (interun_theme_v1), every first-visit tour marked seen (interun_tour_seen_v1, the
// ids read from the app's own tourDefs), the guide marked seen, then the scene's own runner.
// ⚠️ NEVER WHILE npm run verify IS RUNNING: its browser tests take debugging ports from the same range.
import { createServer } from "node:http";
import { readFileSync, mkdirSync, writeFileSync, existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * The runners a scene can start from. Each is a JS expression run on the blank seeding page; it may only write
 * localStorage. "new" is a phone the app has never run on.
 */
export const SEEDS = {
  new: "1",
  // Sam, the made-up runner of tools/store-shots.mjs: week 5 of a 13-week half-marathon plan (its SEED, loaded on use).
  sam: null,
};

/** A personalised profile for a made-up runner, for scenes that need a plan but not Sam's history. */
export function profileSeed(over) {
  return "(() => { const iso = (d) => d.toISOString().slice(0, 10); const now = new Date();" +
    " const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - 14));" +
    " const race = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 20 * 7));" +
    " const prof = Object.assign({ name: 'Sam', avatar: '', status: 'regular', goalDist: 'half', targetS: 6900, targetSet: true," +
    " raceDate: iso(race), startDateIso: iso(start), longRunDay: 6, fitSrc: 'recent', recentDistM: 5000, recentTimeS: 1530," +
    " noRecent: false, easyPaceS: 0, twoKmS: 0, daysPerWeek: 4, volKm: 28, sex: '', strength: true, returning: false," +
    " personalized: true, bRace: null, age: 34 }, " + JSON.stringify(over || {}) + ");" +
    " localStorage.setItem('rc_profile_v1', JSON.stringify(prof)); localStorage.setItem('interun_anchor_v1', iso(start)); return 1; })()";
}

// ---- The wizard, driven to a step by its own functions ---------------------------------------------------------
// A first run answered the way a runner would: each answer goes where the page's own controls put it (the draft and
// its captured fields), and the step is found by NAME in the app's own step list, so a new step cannot shift a scene.
const WIZ_ANSWERS = {
  adult: { status: "regular", canrun: "30", runswk: "3-4", years: "1-3", amb: "half", ambwhen: "1y", returning: "0",
    fitsrc: "recent", recdist: "5k", __f: { s_age: "34", s_rectime: "25:30", s_volume: "25" } },
  youth13: { status: "building", canrun: "20", runswk: "1-2", amb: "5k", returning: "0", __f: { s_age: "13" } },
};
/** Open plan setup with these answers on this step. extra: JS run after the step is drawn. */
export function wizardAt(step, who, extra) {
  const a = JSON.stringify(WIZ_ANSWERS[who || "adult"]);
  return "(() => { startWizard(); const a = " + a + "; const f = a.__f; delete a.__f;" +
    " Object.assign(draft, a); draft.__f = Object.assign(draft.__f || {}, f);" +
    " if (typeof wizApplyDreamSuggestion === 'function') wizApplyDreamSuggestion();" +
    " const ids = wizStepIds(); const i = ids.indexOf(" + JSON.stringify(step) + ");" +
    " if (i < 0) return 'no step " + step + " in ' + ids.join(',');" +
    " state.wizStep = i; render(); " + (extra || "") + "; return 'wizard: ' + ids[state.wizStep]; })()";
}
const typeRace = (q) => "(() => { const el = document.getElementById('rfQ'); el.value = " + JSON.stringify(q) +
  "; el.dispatchEvent(new Event('input', { bubbles: true })); return 1; })()";

// R3: Manage plan's Add a race sheet, from the Plan tab's own Manage plan; a race picked from its list; and saved.
const ADD_RACE = ["document.querySelector('#nav [data-tab=\"plan\"]').click()", "(() => { planAction('manage'); manageAction('race'); return 1; })()"];
const PICK_RACE = "(() => { const r = document.querySelector('#sheetBody [data-rfpick]'); if (!r) return 'no race fits'; r.click(); return 'picked'; })()";
// R4: "A parkrun" opened from the list it is in; its name typed and the nth Saturday chip tapped.
const PARKRUN_OPEN = "(() => { const r = document.querySelector('[data-rfparkrun]'); if (!r) return 'no parkrun row'; r.click(); return 'panel'; })()";
const PARKRUN_FILL = (name, nth) => "(() => { const f = document.getElementById('prName'); if (!f) return 'no name box'; f.value = " + JSON.stringify(name) +
  "; f.dispatchEvent(new Event('input', { bubbles: true })); const c = document.querySelectorAll('[data-prsat]')[" + nth + "]; if (!c) return 'no Saturday'; c.click(); return 'filled'; })()";
// A runner back from a break, on the road plan setup lays (it opens with Rebuild).
const REBUILD_ROAD = "(() => { profile.road = roadFromProposal(roadProposalFor(profile), profile); recompute(); computeToday(); saveProfileStore(); render(); const l = roadLegsNow(profile); return l ? l.map((x) => x.kind + x.weeks).join('>') : 'no road'; })()";
// R5: the barcode page, opened as the Profile row opens it; an ID saved first; a 5K plan whose race is a parkrun on 5 Dec 2026.
const PARKRUN_PAGE = "(() => { state.screen = null; state.tab = 'support'; state.support = 'parkrun'; state.supportFrom = 'profile'; render(); return document.getElementById('pbCard') ? 'card' : 'box'; })()";
// R7: the Profile, and the foot of a page that scrolls inside #view.
const PROFILE = "document.getElementById('profileBtn').click()";
// R8b: a 10K at 40 km a week on five days — a plan that keeps shorter long runs, so Set for you has all three dials to offer.
const R8B_TEN = "draft.days = '5'; draft.goalkind = 'race'; draft.raceManual = '1'; draft.amb = '10k'; draft.__f.s_dist = '10k'; draft.__f.s_date = '2027-05-16'; draft.__f.s_target = '50:00'; draft.__f.s_volume = '40'; render()";
// Scroll whatever scrolls the page (the window, #view) to this share of its height.
// R10: the Plan page with the race card in the middle of the screen; and the seeded runner given a real race from the list.
const R10_PLAN = "(() => { closeSheet(); state.screen = null; state.tab = 'plan'; render(); const c = document.getElementById('planRace'); if (c) c.scrollIntoView({ block: 'center' }); return c ? 'card' : 'no card'; })()";
const R10_NAMED = "(() => { const lo = isoAdd(todayIso(), 16 * 7).toISOString().slice(0, 10); const e = RC.RACE_DIRECTORY.find((r) => r.dist === 'half' && r.city && r.country === 'GB' && r.date > lo);" +
  " profile.raceEvent = { id: e.id, name: e.name, dist: e.dist, date: e.date, city: e.city, region: e.region || '', country: e.country }; profile.raceDate = e.date; recompute(); return e.name; })()";
// R9c: a regular runner on five days, two weeks into a 15-week plan (so there are weeks before next Monday).
const R9C = { daysPerWeek: 5, volKm: 40, raceDate: new Date(Date.now() + 15 * 7 * 864e5).toISOString().slice(0, 10) };
const R9C_OPEN = "(() => { state.tab = 'plan'; render(); planAction('manage'); openProfileEdit('days'); return 'days'; })()";
const R9C_TICK = (days) => "(() => { " + JSON.stringify(days) + ".forEach((d) => document.querySelector('[data-availday=\"' + d + '\"]').click()); const q = document.getElementById('availQ'); if (q) q.scrollIntoView({ block: 'center' }); return 'ticked'; })()";
const R8B_SCROLL = (f) => "(() => { const els = [document.scrollingElement, document.getElementById('view')].filter(Boolean); els.forEach((e) => { e.scrollTop = (e.scrollHeight - e.clientHeight) * " + f + "; }); return 'scrolled'; })()";
const R8A_RACE = "draft.days = '4'; draft.goalkind = 'race'; draft.raceManual = '1'; draft.__f.s_dist = 'half'; draft.__f.s_date = '2027-05-16'; draft.__f.s_target = '1:55:00'; render()";
const VIEW_BOTTOM = "(() => { const v = document.getElementById('view'); v.scrollTop = v.scrollHeight; return 1; })()";
const PARKRUN_ID = "(() => { saveParkrunId('A1234567'); return loadParkrunId(); })()";
const PARKRUN_SAT = { goalDist: "5k", targetS: 1440, raceDate: "2026-12-05", raceEvent: { kind: "parkrun", name: "Hartlepool parkrun", dist: "5k", date: "2026-12-05" } };
// The Undo toast is taken down at once, so it does not stand over the rows the picture is of.
const SAVE_RACE = "(() => { const b = document.getElementById('raceSave'); if (!b) return 'no save'; b.click();" +
  " const t = document.getElementById('undoToast'); if (t) t.classList.remove('on'); return 'saved'; })()";

/**
 * The scenes. { name, seed, runs (true: Sam's logged runs too), steps: [js, …], wait (ms after the last step),
 * ready (a JS condition to wait for), scroll (a JS expression run just before the picture, e.g. to bring a section
 * into view) }.
 */
export const SCENES = [
  { name: "today", seed: "sam", runs: true, steps: [] },
  { name: "plan", seed: "sam", steps: ["document.querySelector('#nav [data-tab=\"plan\"]').click()"] },
  { name: "profile", seed: "sam", steps: ["document.getElementById('profileBtn').click()"] },
  { name: "wizard-aim", seed: "new", steps: [wizardAt("aim")] },
  { name: "wizard-goal", seed: "new", steps: [wizardAt("goal")] },
  // R2 — Find your race, its own page (PLAN.md's five pictures, and the two pages either side of it).
  { name: "race-popular", seed: "new", steps: [wizardAt("race")] },
  { name: "race-hart", seed: "new", steps: [wizardAt("race"), typeRace("hart")], wait: 500 },
  { name: "race-nomatch", seed: "new", steps: [wizardAt("race"), typeRace("zzzz")], wait: 500 },
  { name: "race-sheet", seed: "new", steps: [wizardAt("race"), typeRace("hartlepool"),
    "(() => { const r = document.querySelector('#rfList [data-rfpick]'); if (!r) return 'no row'; r.click(); return 'sheet'; })()"], wait: 700 },
  { name: "race-youth13", seed: "new", steps: [wizardAt("race", "youth13")] },
  { name: "race-chosen-goal", seed: "new", steps: [wizardAt("race"), typeRace("hartlepool"),
    "(() => { document.querySelector('#rfList [data-rfpick]').click(); return 1; })()",
    "(() => { const b = document.querySelector('[data-rfconfirm]'); if (!b) return 'no confirm'; b.click(); return 'confirmed'; })()"], wait: 700 },
  { name: "goal-editor", seed: profileSeed(), steps: ["document.getElementById('profileBtn').click()",
    "(() => { openProfileEdit('goal'); return 1; })()",
    "(() => { const b = document.querySelector('#sheetBody [data-rfchange]'); if (b) b.click(); return b ? 'cleared' : 'finder'; })()"], wait: 700 },
  // R3 — Manage plan › Add a race gets the search. A half 20 weeks out has room for a smaller race; the list depends on
  // the day, so take these with a fixed one: --date 2027-03-07 puts a spring of 5Ks and 10Ks inside the window.
  { name: "addrace-list", seed: profileSeed(), steps: [...ADD_RACE], wait: 600 },
  { name: "addrace-search", seed: profileSeed(), steps: [...ADD_RACE, typeRace("manchester")], wait: 600 },
  { name: "addrace-chosen", seed: profileSeed(), steps: [...ADD_RACE, PICK_RACE], wait: 600 },
  { name: "addrace-manual", seed: profileSeed(), steps: [...ADD_RACE,
    "(() => { const b = document.querySelector('#sheetBody [data-rfmanual]'); if (!b) return 'no way out'; b.click(); return 'form'; })()"], wait: 600 },
  { name: "addrace-breaks", seed: profileSeed(), steps: [...ADD_RACE, PICK_RACE, SAVE_RACE, "(() => { planAction('manage'); return 1; })()"], wait: 900 },
  { name: "addrace-week", seed: profileSeed(), steps: [...ADD_RACE, PICK_RACE, SAVE_RACE,
    "(() => { const w = PLAN.weeks.find((x) => x.secondaryRace && x.secondaryRace.role === 'race'); if (!w) return 'no race week'; selectPlanWeek(w.index); return 'week ' + w.index; })()"],
    wait: 900, scroll: "(() => { const h = document.querySelector('.wk-close'); if (h) h.scrollIntoView({ block: 'start' }); return 1; })()" },
  { name: "addrace-calendar", seed: profileSeed(), steps: [...ADD_RACE, PICK_RACE, SAVE_RACE, "(() => { state.screen = 'calendar'; render(); return 1; })()"],
    wait: 900, scroll: "(() => { const n = profile.bRace && profile.bRace.event ? profile.bRace.event.name : ''; const t = [...document.querySelectorAll('.cal-t')].find((x) => x.textContent === n); if (t) t.scrollIntoView({ block: 'center' }); return t ? 1 : 'no row'; })()" },
  // R4 — a parkrun as a race: its row on the race page, its panel (which parkrun, which Saturday), the read-back, the goal
  // page after "Train for this parkrun", a search that names a parkrun, the same in Manage plan's Add a race (a half 20 weeks
  // out), and a 5K plan's Add a race, which has no room for one. Any day works; --date 2027-03-07 matches R3's pictures.
  { name: "parkrun-panel", seed: "new", steps: [wizardAt("race"), PARKRUN_OPEN], wait: 500 },
  { name: "parkrun-filled", seed: "new", steps: [wizardAt("race"), PARKRUN_OPEN, PARKRUN_FILL("hartlepool", 2)], wait: 500,
    scroll: "(() => { const s = document.getElementById('prSum'); if (s) s.scrollIntoView({ block: 'center' }); return 1; })()" },
  { name: "parkrun-goal", seed: "new", steps: [wizardAt("race"), PARKRUN_OPEN, PARKRUN_FILL("hartlepool", 2),
    "(() => { const b = document.querySelector('[data-pruse]'); if (!b) return 'no use'; b.click(); return 'wizard: ' + wizStepIds()[state.wizStep]; })()"], wait: 700 },
  { name: "parkrun-typed", seed: "new", steps: [wizardAt("race"), typeRace("hartlepool parkrun")], wait: 500 },
  { name: "parkrun-addrace-panel", seed: profileSeed(), steps: [...ADD_RACE, PARKRUN_OPEN, PARKRUN_FILL("albert", 0)], wait: 600 },
  { name: "parkrun-addrace-chosen", seed: profileSeed(), steps: [...ADD_RACE, PARKRUN_OPEN, PARKRUN_FILL("albert", 0),
    "(() => { const b = document.querySelector('#sheetBody [data-pruse]'); if (!b) return 'no use'; b.click(); return 'chosen'; })()"], wait: 700 },
  { name: "parkrun-5k-noroom", seed: profileSeed({ goalDist: "5k", targetS: 1440 }), steps: [...ADD_RACE], wait: 600 },
  // The same 5K plan on the road plan setup lays (a checkpoint every four weeks): the sheet points to the next one.
  { name: "parkrun-5k-checkpoint", seed: profileSeed({ goalDist: "5k", targetS: 1440 }), steps: [
    "(() => { profile.road = roadFromProposal(roadProposalFor(profile), profile); recompute(); computeToday(); saveProfileStore(); render(); return roadLegsNow(profile) ? 'road' : 'no road'; })()",
    ...ADD_RACE], wait: 600 },
  // 2026-12-03 — his report: a parkrun added on a Base Saturday showed as a rest day. A half on the road plan setup lays
  // (Base, then the race block), a parkrun on the second Saturday Add a race offers, saved, then that week of the plan with
  // the Saturday in view. Take it with --date 2026-12-03 for his own Saturday, 12 December.
  { name: "parkrun-road-week", seed: profileSeed(), steps: [
    "(() => { profile.road = roadFromProposal(roadProposalFor(profile), profile); recompute(); computeToday(); saveProfileStore(); render(); const l = roadLegsNow(profile); return l ? l.map((x) => x.kind + x.weeks).join('>') : 'no road'; })()",
    ...ADD_RACE, PARKRUN_OPEN, PARKRUN_FILL("hartlepool", 1),
    "(() => { const b = document.querySelector('#sheetBody [data-pruse]'); if (!b) return 'no use'; b.click(); return 'chosen'; })()",
    SAVE_RACE,
    "(() => { const w = PLAN.weeks.find((x) => x.secondaryRace && x.secondaryRace.role === 'race'); if (!w) return 'no race week'; selectPlanWeek(w.index); return 'week ' + w.index + ' (' + RAW.weeks[w.index - 1].stage + ') ' + profile.bRace.dateIso; })()"],
    wait: 900, scroll: "(() => { const n = [...document.querySelectorAll('#view *')].find((x) => !x.children.length && x.textContent.trim() === 'Hartlepool parkrun'); if (n) n.scrollIntoView({ block: 'center' }); return n ? 1 : 'no parkrun row'; })()" },
  // 2026-12-04 — his question from the parkrun sheet (why does a plan that opens with Rebuild offer races only weeks away?),
  // then his ruling the same day: "allow an easy parkrun in Rebuild weeks". A runner back from a break (Rebuild, then the
  // race block): Add a race's parkrun panel, its lead saying why and that a parkrun can still go in easy, the Rebuild
  // Saturdays first; then the second of them picked (what it does to the plan); then saved, and that week of the plan.
  // Take them with --date 2026-12-03 for his 12 December.
  { name: "parkrun-rebuild-why", seed: profileSeed({ returning: "break" }), steps: [REBUILD_ROAD, ...ADD_RACE, PARKRUN_OPEN,
    PARKRUN_FILL("hartlepool", 1)], wait: 600 },
  { name: "parkrun-rebuild-easy", seed: profileSeed({ returning: "break" }), steps: [REBUILD_ROAD, ...ADD_RACE, PARKRUN_OPEN,
    PARKRUN_FILL("hartlepool", 1),
    "(() => { const b = document.querySelector('#sheetBody [data-pruse]'); if (!b) return 'no use'; b.click(); return 'chosen ' + (RACE_DRAFT && RACE_DRAFT.dateIso); })()"],
    wait: 700, scroll: "(() => { const v = document.querySelector('#sheetBody .po-verdict'); if (v) v.scrollIntoView({ block: 'center' }); return v ? 1 : 'no verdict'; })()" },
  { name: "parkrun-rebuild-week", seed: profileSeed({ returning: "break" }), steps: [REBUILD_ROAD, ...ADD_RACE, PARKRUN_OPEN,
    PARKRUN_FILL("hartlepool", 1),
    "(() => { const b = document.querySelector('#sheetBody [data-pruse]'); if (!b) return 'no use'; b.click(); return 'chosen'; })()",
    SAVE_RACE,
    "(() => { const w = PLAN.weeks.find((x) => x.secondaryRace && x.secondaryRace.role === 'easy'); if (!w) return 'no easy week'; selectPlanWeek(w.index); return 'week ' + w.index + ' (' + RAW.weeks[w.index - 1].stage + ') ' + profile.bRace.dateIso; })()"],
    wait: 900, scroll: "(() => { const n = [...document.querySelectorAll('#view *')].find((x) => !x.children.length && /^Hartlepool parkrun, easy$|^Long run with Hartlepool parkrun$/.test(x.textContent.trim())); if (n) n.scrollIntoView({ block: 'center' }); return n ? 1 : 'no parkrun row'; })()" },
  // R5 (2026-12-04) — your parkrun barcode: the page with nothing saved (the box), the page with a barcode, and Today on a
  // parkrun Saturday (the row, then its sheet). Take the Today ones with --date 2026-12-05 (a Saturday): the seed puts a
  // 5K plan's race, Hartlepool parkrun, on that day.
  { name: "parkrun-barcode-empty", seed: profileSeed(), steps: [PARKRUN_PAGE], wait: 500 },
  { name: "parkrun-barcode", seed: profileSeed(), steps: [PARKRUN_ID, PARKRUN_PAGE], wait: 500 },
  { name: "parkrun-barcode-today", seed: profileSeed(PARKRUN_SAT), steps: [PARKRUN_ID, "(() => { render(); return document.getElementById('pbToday') ? 'row' : 'no row (is --date 2026-12-05?)'; })()"],
    wait: 600, scroll: "(() => { const r = document.getElementById('pbToday'); if (r) r.scrollIntoView({ block: 'center' }); return r ? 1 : 'no row'; })()" },
  { name: "parkrun-barcode-sheet", seed: profileSeed(PARKRUN_SAT), steps: [PARKRUN_ID, "(() => { render(); const r = document.getElementById('pbToday'); if (!r) return 'no row'; r.click(); return 'sheet'; })()"], wait: 600 },
  // R7 — the Profile as an account page, with and without run history. ⚠️ #view scrolls, not the document, so --full
  // hangs here: the lower part of the page is its own picture, scrolled in a step.
  { name: "account-new", seed: profileSeed(), steps: [PROFILE], wait: 400 },
  { name: "account-new-lower", seed: profileSeed(), steps: [PROFILE], wait: 400, scroll: VIEW_BOTTOM },
  { name: "account-runs", seed: "sam", runs: true, steps: [PROFILE], wait: 400 },
  { name: "account-runs-mid", seed: "sam", runs: true, steps: [PROFILE], wait: 400, scroll: "(() => { document.getElementById('view').scrollTop = 520; return 1; })()" },
  { name: "account-runs-lower", seed: "sam", runs: true, steps: [PROFILE], wait: 400, scroll: VIEW_BOTTOM },
  { name: "find-race", seed: profileSeed(), steps: [PROFILE, "(() => { document.querySelector('#view [data-pf=\"races\"]').click(); return 1; })()"], wait: 500 },
  { name: "find-race-sheet", seed: profileSeed(), steps: [PROFILE, "(() => { document.querySelector('#view [data-pf=\"races\"]').click(); return 1; })()",
    "(() => { const r = document.querySelector('#view [data-rfpick]'); if (!r) return 'no row'; r.click(); return 'sheet'; })()"], wait: 600 },
  { name: "find-race-wizard", seed: profileSeed(), steps: [PROFILE, "(() => { document.querySelector('#view [data-pf=\"races\"]').click(); return 1; })()",
    "(() => { const r = document.querySelector('#view [data-rfpick]'); if (!r) return 'no row'; r.click(); return 'sheet'; })()",
    "(() => { const b = document.querySelector('[data-rfconfirm]'); if (!b) return 'no confirm'; b.click(); return 'confirmed'; })()",
    "(() => { const at = wizStepIds().indexOf('race'); for (let i = 0; i <= at; i++) { captureSetupFields(); state.wizStep = i; render(); } return at; })()"], wait: 600 },
  // R8a — one tap per page: Back and close at the top, one Continue, "Why we ask" behind a "?", the start page.
  // R8A_RACE: a half on a date typed by hand (Add it yourself), so the later pages have a plan to show.
  { name: "r8a-safety", seed: "new", steps: [wizardAt("safety")] },
  { name: "r8a-today", seed: "new", steps: [wizardAt("today")] },
  { name: "r8a-today-why", seed: "new", steps: [wizardAt("today"), "(() => { const d = document.querySelector('.wz-why-d'); if (!d) return 'no ?'; d.open = true; return 'open'; })()"] },
  { name: "r8a-level", seed: "new", steps: [wizardAt("level")] },
  { name: "r8a-goal", seed: "new", steps: [wizardAt("goal")] },
  { name: "r8a-plan", seed: "new", steps: [wizardAt("plan", "adult", R8A_RACE)] },
  { name: "r8a-schedule", seed: "new", steps: [wizardAt("schedule", "adult", R8A_RACE)] },
  { name: "r8a-start", seed: "new", steps: [wizardAt("start", "adult", R8A_RACE)] },
  { name: "r8a-start-pick", seed: "new", steps: [wizardAt("start", "adult", R8A_RACE + "; draft.startPick = 'pick'; draft.__f.s_startdate = isoAdd(todayIso(), 10).toISOString().slice(0, 10); render()")] },
  { name: "r8a-start-norace", seed: "new", steps: [wizardAt("start", "adult", "draft.goalkind = 'norace'; render()")] },
  { name: "r8a-summary", seed: "new", steps: [wizardAt("summary", "adult", R8A_RACE)] },
  { name: "r8a-close", seed: "new", steps: [wizardAt("plan", "adult", R8A_RACE), "(() => { document.getElementById('wizClose').click(); return 'asked'; })()"], wait: 400 },
  // R8b: Set for you (a 10K at 40 km a week on five days, so all three dials can be chosen; a habit-builder, for whom none can),
  // its Edit open, the read-back, a summary whose plan cannot be built, and the ready card after Start my plan.
  { name: "r8b-tuned", seed: "new", steps: [wizardAt("tuned", "adult", R8B_TEN)] },
  { name: "r8b-tuned-edit", seed: "new", steps: [wizardAt("tuned", "adult", R8B_TEN), "(() => { document.getElementById('wizTuneEdit').click(); return 'edit'; })()"] },
  { name: "r8b-tuned-beginner", seed: "new", steps: [wizardAt("tuned", "adult", "draft.status = 'building'; " + R8A_RACE)] },
  { name: "r8b-summary", seed: "new", steps: [wizardAt("summary", "adult", R8A_RACE + "; draft.strength = '2'; draft.wizRemind = '1'")] },
  { name: "r8b-summary-mid", seed: "new", steps: [wizardAt("summary", "adult", R8A_RACE + "; draft.strength = '2'; draft.wizRemind = '1'"), R8B_SCROLL(0.5)] },
  { name: "r8b-summary-end", seed: "new", steps: [wizardAt("summary", "adult", R8A_RACE + "; draft.strength = '2'; draft.wizRemind = '1'"), R8B_SCROLL(1)] },
  { name: "r8b-summary-fail", seed: "new", steps: [wizardAt("summary", "adult", R8A_RACE + "; draft.__f.s_startdate = '2027-06-01'; render()")] },
  // R9b: Which days can you run? — empty, ticked with the long run chosen (the engine's layout under it), six ticked for
  // four runs, back-to-back harder days, and the summary's read-back.
  { name: "r9b-days-empty", seed: "new", steps: [wizardAt("days", "adult", R8A_RACE)] },
  { name: "r9b-days", seed: "new", steps: [wizardAt("days", "adult", R8A_RACE + "; draft.availDays = [1, 3, 5, 6]; render()")] },
  { name: "r9b-days-end", seed: "new", steps: [wizardAt("days", "adult", R8A_RACE + "; draft.availDays = [1, 3, 5, 6]; render()"), R8B_SCROLL(1)] },
  { name: "r9b-days-six", seed: "new", steps: [wizardAt("days", "adult", R8A_RACE + "; draft.availDays = [0, 1, 2, 3, 4, 6]; render()"), R8B_SCROLL(1)] },
  { name: "r9b-days-tight", seed: "new", steps: [wizardAt("days", "adult", R8A_RACE + "; draft.availDays = [0, 4, 5, 6]; render()"), R8B_SCROLL(1)] },
  { name: "r9b-days-error", seed: "new", steps: [wizardAt("days", "adult", R8A_RACE + "; draft.availDays = [1, 3]; render()"), "(() => { document.getElementById('wizNext').click(); return 'tried'; })()"] },
  { name: "r9b-schedule", seed: "new", steps: [wizardAt("schedule", "adult", R8A_RACE)] },
  { name: "r9b-summary", seed: "new", steps: [wizardAt("summary", "adult", R8A_RACE + "; draft.availDays = [1, 3, 5, 6]; draft.wizRemind = '0'"), R8B_SCROLL(0.5)] },
  // R9c: changing your days mid-plan — the tick list in Manage plan (any day, ticked, too few), the preview, the move row.
  { name: "r9c-days", seed: profileSeed(R9C), steps: [R9C_OPEN] },
  { name: "r9c-days-ticked", seed: profileSeed(R9C), steps: [R9C_OPEN, R9C_TICK([0, 1, 3, 5, 6])] },
  { name: "r9c-days-few", seed: profileSeed(R9C), steps: [R9C_OPEN, R9C_TICK([1, 3, 5])] },
  { name: "r9c-preview", seed: profileSeed(R9C), steps: [R9C_OPEN, R9C_TICK([0, 1, 3, 5, 6]), "(() => { document.getElementById('saveProfile').click(); return 'preview'; })()"], wait: 900 },
  { name: "r9c-preview-tight", seed: profileSeed(R9C), steps: [R9C_OPEN, R9C_TICK([0, 1, 4, 5, 6]), "(() => { document.getElementById('saveProfile').click(); return 'preview'; })()"], wait: 900 },
  { name: "r9c-move", seed: profileSeed(Object.assign({ availDays: [0, 1, 3, 5, 6] }, R9C)), steps: ["(() => { const wi = PLAN.weeks.findIndex((w) => w.startIso === weekMondayOf(todayIso())); const run = PLAN.weeks[wi].sessions.find((x) => PRIMARY_TYPES[x.type]); openSessionSheet(rawSessionById(wi + 1, run.id), wi + 1); const m = document.querySelector('#sheetBody .sd-move'); if (m) m.scrollIntoView({ block: 'center' }); return 'move'; })()"], wait: 600 },
  // R10: the Plan page's race card — a race the runner typed, a race from the list (with its place), and the race's sheet.
  { name: "r10-plan", seed: profileSeed(), steps: [R10_PLAN] },
  { name: "r10-plan-named", seed: profileSeed(), steps: [R10_NAMED, R10_PLAN] },
  { name: "r10-sheet", seed: profileSeed(), steps: [R10_NAMED, R10_PLAN, "(() => { document.getElementById('planRaceOpen').click(); return 'sheet'; })()"], wait: 600 },
  // 2026-12-14 — the Plan page's "Your race is … away" note counts from today. A half 25 weeks off (five more than its
  // 20-week block), on a plan made three weeks ago: the note must give today's count, not 28, and name the block's Monday.
  { name: "plan-lead-note", seed: profileSeed({ startDateIso: new Date(Date.now() - 21 * 864e5).toISOString().slice(0, 10), raceDate: new Date(Date.now() + (25 * 7 - 2) * 864e5).toISOString().slice(0, 10) }),
    steps: ["(() => { closeSheet(); state.screen = null; state.tab = 'plan'; render(); const n = document.getElementById('planLead'); if (n) n.scrollIntoView({ block: 'center' }); return n ? n.textContent : 'no note'; })()"] },
  { name: "r8b-ready", seed: "new", steps: [wizardAt("summary", "adult", R8A_RACE + "; draft.wizRemind = '0'"), "(() => { document.getElementById('wizNext').click(); return 'started'; })()"], wait: 1500 },
];

// ---- the clock: the page's Date moved to a chosen day, 07:10, and running on from there ------------------------
const clockFor = (iso) => `(() => {
  const RealDate = Date;
  const target = new RealDate(${JSON.stringify(iso)} + "T07:10:00").getTime();
  const OFFSET = target - RealDate.now();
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

function parseArgs(argv) {
  const o = { names: [], out: "screen-shots", themes: ["light", "dark"], date: "", dpr: 2, w: 375, h: 812, full: false,
    list: false, all: false, scenes: "", seed: "new", js: [], name: "" };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const next = () => { if (i + 1 >= argv.length) throw new Error(a + " needs a value"); return argv[++i]; };
    if (a === "--list") o.list = true;
    else if (a === "--all") o.all = true;
    else if (a === "--full") o.full = true;
    else if (a === "--out") o.out = next();
    else if (a === "--themes") o.themes = next().split(",").map((t) => t.trim()).filter(Boolean);
    else if (a === "--date") o.date = next();
    else if (a === "--dpr") o.dpr = Number(next()) || 2;
    else if (a === "--size") { const m = /^(\d+)x(\d+)$/.exec(next()); if (!m) throw new Error("--size wants WxH, e.g. 375x812"); o.w = Number(m[1]); o.h = Number(m[2]); }
    else if (a === "--scenes") o.scenes = next();
    else if (a === "--seed") o.seed = next();
    else if (a === "--js") o.js.push(next());
    else if (a === "--name") o.name = next();
    else if (a.startsWith("--")) throw new Error("unknown option " + a);
    else o.names.push(a);
  }
  for (const t of o.themes) if (t !== "light" && t !== "dark") throw new Error("a theme is light or dark, not " + t);
  if (o.date && !/^\d{4}-\d{2}-\d{2}$/.test(o.date)) throw new Error("--date wants YYYY-MM-DD");
  return o;
}

/** Take the pictures. Returns [{ name, theme, file, said }]. Exported so a test or another tool can call it. */
export async function shoot(scenes, opts) {
  const o = Object.assign({ out: "screen-shots", themes: ["light", "dark"], date: "", dpr: 2, w: 375, h: 812, full: false, log: () => {} }, opts || {});
  const pagePath = join(ROOT, "docs", "index.html");
  if (!existsSync(pagePath)) throw new Error("docs/index.html is not built — run node web/app.ts");
  const PAGE = readFileSync(pagePath);
  const server = createServer((req, res) => {
    const path = (req.url || "/").split("?")[0];
    if (path === "/") { res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" }); res.end(PAGE); return; }
    if (path === "/seed") { res.writeHead(200, { "content-type": "text/html; charset=utf-8" }); res.end("<!doctype html><title>seed</title>"); return; }
    res.writeHead(404); res.end();
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", () => r()));
  const ORIGIN = "http://127.0.0.1:" + server.address().port;
  const { openBrowser } = await import(pathToFileURL(join(ROOT, "test", "share-export-harness.ts")).href);
  const sam = await import(pathToFileURL(join(ROOT, "tools", "store-shots.mjs")).href);
  const s = await openBrowser();
  const done = [];
  try {
    await s.metrics(o.w, o.h, o.dpr);
    await s.cdp("Page.enable");
    await s.cdp("Emulation.setTimezoneOverride", { timezoneId: "Europe/London" });
    // No animation is half-way through when the picture is taken (a sheet's slide-up, a card's fade).
    await s.cdp("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
    // A phone shows no scrollbar down the side of the page; headless Chrome draws one unless told not to.
    await s.cdp("Emulation.setScrollbarsHidden", { hidden: true });
    if (o.date) await s.cdp("Page.addScriptToEvaluateOnNewDocument", { source: clockFor(o.date) });
    const waitFor = async (cond, ms) => {
      const end = Date.now() + ms;
      while (Date.now() < end) {
        if (await s.ev("(() => { try { return !!(" + cond + "); } catch (e) { return false; } })()")) return true;
        await sleep(100);
      }
      return false;
    };
    const go = async (path) => {
      await s.ev("location.href = " + JSON.stringify(ORIGIN + path));
      if (!(await waitFor("location.href === " + JSON.stringify(ORIGIN + path) + " && document.readyState === 'complete'", 20000)))
        throw new Error("the page never loaded " + path);
    };
    // The tour ids, from the app itself: load it once on an empty store and ask.
    await go("/?v=0");
    if (!(await waitFor("typeof tourDefs === 'function'", 15000))) throw new Error("the app did not start (tourDefs is missing)");
    const tours = await s.ev("Object.keys(tourDefs())");
    let v = 1;
    for (const sc of scenes) {
      for (const theme of o.themes) {
        await go("/seed");
        const seed = sc.seed == null ? "new" : sc.seed;
        const seedJs = seed === "sam" ? sam.SEED : Object.prototype.hasOwnProperty.call(SEEDS, seed) ? SEEDS[seed] : seed;
        await s.ev("(() => { localStorage.clear(); return 1; })()");
        await s.ev(seedJs);
        await s.ev("(() => { const m = {}; " + JSON.stringify(tours) + ".forEach((k) => { m[k] = '2026-01-01'; });" +
          " localStorage.setItem('interun_tour_seen_v1', JSON.stringify(m)); localStorage.setItem('interun_guide_seen', '1');" +
          " localStorage.setItem('interun_theme_v1', " + JSON.stringify(theme) + "); return 1; })()");
        await go("/?v=" + (v++));
        if (!(await waitFor("typeof tourDefs === 'function' && typeof render === 'function'", 15000))) throw new Error(sc.name + ": the app did not start");
        // Past the launch: the splash goes by itself; the welcome-back (a stored runner) and the welcome (a new one) are tapped.
        await waitFor("!document.getElementById('splash')", 8000);
        await s.ev("(() => { const w = document.getElementById('welcomeback'); if (w) w.click();" +
          " const f = document.getElementById('welcome'), g = document.getElementById('welcomeGo'); if (f && f.classList.contains('on') && g) g.click(); return 1; })()");
        await waitFor("!document.getElementById('welcomeback') && !(document.getElementById('welcome') && document.getElementById('welcome').classList.contains('on'))", 4000);
        // Sam's logged runs are made by the app's own functions, so they need the app running: add them, then launch again.
        if (seed === "sam" && sc.runs) {
          await s.ev(sam.RUNS);
          await go("/?v=" + (v++));
          await waitFor("typeof render === 'function' && !document.getElementById('splash')", 15000);
          await s.ev("(() => { const w = document.getElementById('welcomeback'); if (w) w.click(); return 1; })()");
          await waitFor("!document.getElementById('welcomeback')", 4000);
        }
        let said = "";
        for (const step of (sc.steps || [])) {
          said = String(await s.ev(step, true));
          await sleep(250);
        }
        if (sc.ready && !(await waitFor(sc.ready, 10000))) o.log("  ⚠️ " + sc.name + ": not ready (" + sc.ready + ")");
        await sleep(sc.wait != null ? sc.wait : 400);
        if (sc.scroll) { await s.ev(sc.scroll); await sleep(200); }
        const mode = await s.ev("document.documentElement.getAttribute('data-theme')");
        if (mode !== theme) throw new Error(sc.name + ": the page is in " + mode + " mode, not " + theme);
        const shot = await s.cdp("Page.captureScreenshot", { format: "png", captureBeyondViewport: !!o.full });
        const dir = resolve(ROOT, o.out);
        mkdirSync(dir, { recursive: true });
        const file = join(dir, sc.name + "-" + theme + ".png");
        writeFileSync(file, Buffer.from(shot.data, "base64"));
        // The picture's own size, read from its header: a 1px-tall window has cost this project a day before.
        const buf = Buffer.from(shot.data, "base64");
        const pw = buf.readUInt32BE(16), ph = buf.readUInt32BE(20);
        if (!o.full && (pw !== o.w * o.dpr || ph !== o.h * o.dpr)) throw new Error(sc.name + " came out " + pw + "x" + ph + ", not " + (o.w * o.dpr) + "x" + (o.h * o.dpr));
        // Sideways scroll is the commonest way a screen does not fit a phone: said beside every picture.
        const wide = await s.ev("document.documentElement.scrollWidth - document.documentElement.clientWidth");
        o.log("  ✓ " + file.replace(ROOT, "") + "  " + pw + "x" + ph + (wide > 0 ? "  ⚠️ " + wide + "px wider than the screen" : "") + (said ? "  (" + said + ")" : ""));
        done.push({ name: sc.name, theme, file, said, wide });
      }
    }
  } finally {
    try { s.close(); } catch (e) {}
    try { server.close(); } catch (e) {}
  }
  return done;
}

if (import.meta.url === pathToFileURL(process.argv[1] || "").href) {
  (async () => {
    const o = parseArgs(process.argv.slice(2));
    let scenes = SCENES.slice();
    if (o.scenes) {
      const mod = await import(pathToFileURL(resolve(process.cwd(), o.scenes)).href);
      const more = mod.default || mod.SCENES;
      if (!Array.isArray(more)) throw new Error(o.scenes + " must export an array of scenes (default, or SCENES)");
      scenes = scenes.concat(more);
    }
    if (o.list) { for (const sc of scenes) console.log(sc.name + "  (seed: " + (typeof sc.seed === "string" && sc.seed.length > 20 ? "its own runner" : sc.seed || "new") + ")"); return; }
    let run = [];
    if (o.js.length) run.push({ name: o.name || "screen", seed: o.seed, steps: o.js });
    if (o.all) run = run.concat(scenes);
    for (const n of o.names) {
      const sc = scenes.find((x) => x.name === n);
      if (!sc) throw new Error("no scene called " + n + " — try --list");
      run.push(sc);
    }
    if (!run.length) { console.log("Nothing to take. Name a scene (--list shows them), or use --all, or --js with --name."); process.exit(1); }
    console.log("screen-shots: " + run.length + " scene(s) × " + o.themes.join(" + ") + " at " + o.w + "x" + o.h + (o.date ? ", clock on " + o.date : ""));
    await shoot(run, Object.assign({}, o, { log: (m) => console.log(m) }));
    console.log("done → " + o.out + "/");
    process.exit(0);
  })().catch((e) => { console.error(String(e && e.stack || e)); process.exit(1); });
}
