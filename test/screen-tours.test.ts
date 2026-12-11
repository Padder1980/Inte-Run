import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { openBrowser, type Session } from "./share-export-harness.ts";

/**
 * FIRST-VISIT SCREEN TOURS (2026-11-29).
 *
 * The owner, after TestFlight testers said they could not tell what to do on each screen: "For the first time they go
 * on each screen within the app, I would like there to be a pop up tutorial that shows the user what each part of the
 * page does and how to use each function within each menu. This would include for the current users."
 *
 * Two halves. The first reads the built page: the tours' words, where the store lives, who waits for whom, the stacking
 * order and Reduce Motion. The second drives the REAL page in headless Chrome — the share-card export gate's browser
 * (share-export-harness.ts), so a missing browser is a named failure, never a silent skip — as the made-up runner the
 * App Store screenshots use (tools/store-shots.mjs: "Sam", week 5 of a half-marathon plan, on a Sunday), and opens every
 * screen with its own button.
 * ⚠️ THE LIST OF STEPS IS NEVER WRITTEN HERE. It is read from tourDefs() in the page, so a step added, renamed or pointed
 * somewhere new is checked without anyone touching this file; only how to reach each screen is listed, and a tour with
 * no way in fails by name.
 */

const PAGE = readFileSync(new URL("../web/app.html", import.meta.url), "utf8");
const APP = [...PAGE.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1] || "").find((b) => b.includes("function tourDefs("));
assert.ok(APP, "tourDefs is not in the build — run node web/app.ts");
const CSS = (PAGE.match(/<style>([\s\S]*?)<\/style>/) || [])[1] || "";

function fnBody(name: string): string {
  const at = APP!.indexOf("\nfunction " + name + "(");
  assert.ok(at >= 0, "no function " + name + " in the build");
  let d = 0;
  for (let i = APP!.indexOf("{", at); i < APP!.length; i++) {
    if (APP![i] === "{") d++;
    else if (APP![i] === "}" && --d === 0) return APP!.slice(at + 1, i + 1);
  }
  throw new Error("unbalanced braces in " + name);
}
const decomment = (s: string) => s.replace(/^\s*\/\*[\s\S]*?\*\//gm, " ").replace(/(^|[^:'"\\])\/\/[^\n]*/g, "$1 ");
type Step = { t?: string | string[]; u?: string[]; h: string; b: string };
type Tour = { title: string; sheet?: boolean; when?: string; steps: Step[] };
const DEFS = new Function(fnBody("tourDefs") + "\nreturn tourDefs();")() as Record<string, Tour>;
const IDS = Object.keys(DEFS);

/* ---- the built page ------------------------------------------------------------------------------ */

test("the seen store is a new interun_ key, so every runner — new or not — starts with no tours seen", () => {
  assert.match(APP!, /\nconst TOUR_KEY = "interun_tour_seen_v1";/, "the store key moved or lost its interun_ prefix (backups find keys by it)");
  // ⚠️ With the store keys, ABOVE the launch's first build: render() asks for a tour on the first Today render, and the
  // share offer and the road checkpoint read TOUR from that same render (launch-order.test.ts follows the whole launch).
  const launch = APP!.indexOf("try { recompute(); }");
  assert.ok(launch > 0, "the launch's first build was not found");
  for (const decl of ["const TOUR_KEY", "let TOUR = null", "let TOUR_TIMER", "let TOUR_PENDING"])
    assert.ok(APP!.indexOf(decl) >= 0 && APP!.indexOf(decl) < launch, decl + " is not declared above the launch");
  // Nothing anywhere seeds it as seen: a runner from before this build meets every tour once.
  assert.equal((decomment(APP!).match(/TOUR_KEY/g) || []).length, 4, "TOUR_KEY is read or written somewhere new");
});

test("every tour is short and in plain words: 7 steps at most, a short heading, one or two sentences", () => {
  assert.ok(IDS.length >= 11, "fewer tours than the owner approved: " + IDS.join(", "));
  for (const id of IDS) {
    const t = DEFS[id]!;
    assert.ok(t.title && t.steps.length >= 3 && t.steps.length <= 7, id + " has " + t.steps.length + " steps");
    if (t.sheet) assert.ok(t.when && t.when.startsWith("#sheetBody "), id + " is a sheet's tour with no test for its sheet");
    for (const s of t.steps) {
      assert.ok(s.t || (s.u && s.u.length), id + " / " + s.h + " points at nothing");
      assert.ok(s.h.length >= 3 && s.h.length <= 28, id + ": the heading \"" + s.h + "\" is not short");
      assert.ok(s.b.length <= 120, id + " / " + s.h + ": " + s.b.length + " characters is not a quick read");
      const sentences = s.b.split(/[.?!](?:\s|$)/).filter((x) => x.trim()).length;
      assert.ok(sentences <= 3, id + " / " + s.h + " says " + sentences + " things");
    }
  }
});

test("every tour has a way in: its screen in tourIdNow, or the code that opens its sheet asks for it", () => {
  const now = decomment(fnBody("tourIdNow"));
  const src = decomment(APP!);
  for (const id of IDS) {
    const viaScreen = new RegExp("[:?]\\s*\"" + id + "\"").test(now);
    const viaSheet = src.includes('maybeTour("' + id + '")');
    assert.ok(viaScreen || viaSheet, id + " is defined but nothing ever asks for it");
    assert.ok(!(viaScreen && DEFS[id]!.sheet), id + " is a sheet's tour but tourIdNow hands it a screen");
  }
});

test("one pop-up at a time: the others wait for a tour, and each one closing asks for it again", () => {
  assert.match(decomment(fnBody("shareOfferBlocked")), /if \(TOUR\) return true;/, "the share offer opens over a tour");
  assert.match(decomment(fnBody("maybeRoadPopup")), /if \(TOUR\) return;/, "the road checkpoint opens over a tour");
  assert.match(decomment(fnBody("maybeAutoGuide")), /!tourUp\(\)/, "the sessions guide opens over a tour");
  assert.match(decomment(fnBody("maybeCalTip")), /\|\| TOUR\)/, "the move-a-workout lesson opens over a tour");
  // ...and asks with the whole wait from now (tourKick), so the tour comes after whatever else that moment opens.
  for (const f of ["closeSheet", "closeGuide", "closeExtras", "closeCalTip", "tourReplayAll"])
    assert.match(decomment(fnBody(f)), /tourKick\(\)/, f + " does not ask for the tour that waited for it");
  // The launch overlays leaving ask too — whichever of the two goes LAST (pc-welcome-quick-tap; see the test at the end).
  const gone = decomment(fnBody("launchOverlaysGone"));
  assert.match(gone, /^function launchOverlaysGone\(\) \{\s*if \(\$\("splash"\) \|\| \$\("welcomeback"\)\) return;/, "it asks while a launch overlay is still up");
  assert.match(gone, /maybeAutoGuide\(\); maybeRoadPopup\(\); maybeShareOffer\(\);[\s\S]*tourKick\(\);/, "it does not ask Today's pop-ups and the tour");
  assert.match(decomment(APP!), /sp\.remove\(\); syncThemeColor\(\); launchOverlaysGone\(\);/, "the splash leaving does not ask");
  assert.match(decomment(APP!), /ov\.remove\(\); syncThemeColor\(\); launchOverlaysGone\(\);/, "the welcome-back leaving does not ask");
  assert.match(decomment(fnBody("tourKick")), /clearTimeout\(TOUR_TIMER\)/, "a kick does not restart the wait");
  assert.match(decomment(fnBody("closeTour")), /maybeAutoGuide\(\); maybeRoadPopup\(\); maybeShareOffer\(\);/,
    "a tour on Today closing does not hand Today back to its own pop-ups");
  // Above the first screen branch, because every branch returns.
  const r = decomment(fnBody("render"));
  assert.ok(r.indexOf("tourOnRender();") > 0 && r.indexOf("tourOnRender();") < r.indexOf('if (state.screen === "wizard")'),
    "render() asks for a tour below a branch that returns");
  assert.match(decomment(fnBody("wire")), /^function wire\(\) \{\s*tourReflow\(\);/, "a repaint under a tour does not re-measure it");
  assert.match(decomment(fnBody("openSessionSheet")), /classList\.add\("on"\);\s*maybeTour\("session"\);/);
  // R6 (2026-12-11): Manage plan is a page, so its tour is a screen tour, asked for by render() like any screen's.
  assert.match(decomment(fnBody("tourIdNow")), /manage: "manage"/, "the Manage plan page has no tour of its own");
  assert.match(decomment(fnBody("openManagePlan")), /state\.screen = "manage";\s*render\(\);/);
  // Never over plan setup, the profile form or any run; never before there is a plan; never in the background.
  const b = decomment(fnBody("tourBlocked"));
  for (const s of ['"wizard"', '"setup"', '"live"', '"watchlive"', '"trialrun"', "liveRunning()", "watchLiveActive()",
    "!profile.personalized", "document.hidden", "tourOtherPopup("])
    assert.ok(b.includes(s), "tourBlocked no longer checks " + s);
});

test("it stacks above the bottom sheet and the guide, and below the lesson, the launch overlays and the editors", () => {
  const z = (sel: string) => {
    const m = CSS.match(new RegExp("\\n" + sel.replace(/\./g, "\\.") + " \\{[^}]*z-index: *(\\d+)"));
    assert.ok(m, "no z-index for " + sel);
    return Number(m![1]);
  };
  const tour = z(".tour-ov");
  for (const below of [".sheet-ov", ".guide-ov"]) assert.ok(z(below) < tour, ".tour-ov is not above " + below);
  for (const above of [".caltip-ov", ".welcome", ".sst-ov", ".splash"]) assert.ok(z(above) > tour, ".tour-ov is not below " + above);
  assert.match(CSS, /\n\.club-ed, \.club-view \{[^}]*z-index: *96/, "the club viewer's layer moved");
});

test("Reduce Motion: the card does not animate and the spotlight does not glide", () => {
  // The global rule is TRANSITIONS ONLY, so the card's keyframe needs its own block (move-workout.test.ts says why).
  assert.match(CSS, /@media \(prefers-reduced-motion: reduce\) \{\s*\.tour-ov\.on \.tour-card \{ animation: none; \}\s*\n\}/);
  assert.match(CSS, /@media \(prefers-reduced-motion: reduce\) \{ \* \{ transition: none !important; \} \}/);
});

/* ---- the real page, in a browser ------------------------------------------------------------------ */

let s: Session;
let server: Server;
let ORIGIN = "";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function ev(expr: string): Promise<any> {
  for (let i = 0; i < 40; i++) {
    try { return await s.ev(expr); } catch (e) {
      // A navigation in flight destroys the context; anything else is a real failure.
      if (!/context|Cannot find|navigat|not defined/i.test(String(e))) throw e;
      await sleep(150);
    }
  }
  return s.ev(expr);
}
async function waitFor(cond: string, ms: number, what: string): Promise<void> {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await ev("(() => { try { return !!(" + cond + "); } catch (e) { return false; } })()")) return;
    await sleep(100);
  }
  let state = "";
  try {
    state = JSON.stringify(await s.ev("(() => { try { return { tour: TOUR && TOUR.id, pending: TOUR_PENDING, tab: state.tab, screen: state.screen," +
      " sheet: tourSheetUp(), sheetText: (document.getElementById('sheetBody') || {}).innerText ? document.getElementById('sheetBody').innerText.slice(0, 60) : ''," +
      " other: tourOtherPopup(false), hidden: document.hidden, today: todayIso(), seen: localStorage.getItem('interun_tour_seen_v1') }; } catch (e) { return String(e); } })()"));
  } catch (e) { state = String(e); }
  assert.fail("waited " + ms + " ms for " + what + " — " + state);
}
/** Load the page and get past the launch: the splash, then the welcome-back (a tap dismisses it). */
async function boot(v: number): Promise<void> {
  await s.ev("location.href = " + JSON.stringify(ORIGIN + "/?v=" + v));
  await waitFor("location.search === '?v=" + v + "' && document.readyState === 'complete' && typeof tourDefs === 'function'", 15000, "the page to load");
  // ⚠️ After the splash has gone, as a runner reading the welcome taps it. A tap in the splash's last 0.6 s fade leaves the
  // splash in the page when the welcome-back hands over, so that launch's share offer and guide stand down (they come
  // back on the next render) — and the tour, asked again a moment later, would be first. Real, harmless, not this test.
  await waitFor("!document.getElementById('splash') && (document.getElementById('welcomeback') || (profile && !profile.personalized))", 8000, "the welcome-back");
  await ev("(() => { const w = document.getElementById('welcomeback'); if (w) w.click(); return 1; })()");
  await waitFor("!document.getElementById('welcomeback') && !document.getElementById('splash')", 4000, "the launch overlays to go");
}
/** Every tour marked seen except these. */
const onlyUnseen = (...ids: string[]) =>
  "(() => { const m = {}; Object.keys(tourDefs()).forEach((k) => { if (" + JSON.stringify(ids) + ".indexOf(k) < 0) m[k] = '2026-01-01'; });" +
  " localStorage.setItem('interun_tour_seen_v1', JSON.stringify(m)); return 1; })()";
// Back to Today, on today (an earlier screen can leave Today's week strip on another day, and View session follows it).
const RESET = "(() => { try { closeTour(); } catch (e) {} try { closeSheet(); } catch (e) {} state.screen = null; state.support = null;" +
  " state.tab = 'today'; state.selDay = TODAY_DOW; state.selWeek = CURRENT_WEEK; render(); return 1; })()";
const tapNav = (tab: string) => "document.querySelector('#nav [data-tab=\"" + tab + "\"]').click()";

/**
 * How to reach each screen — with its own button, the way a runner does. The steps themselves come from the page.
 * ⚠️ A tour with no entry here fails "every step of every tour", by name: a new tour has to say how it is reached.
 */
const OPEN: Record<string, string> = {
  today: tapNav("plan") + "; " + tapNav("today"),
  plan: tapNav("plan"),
  logbook: "state.actTab = 'workouts'; " + tapNav("activities"),
  club: tapNav("community"),
  support: tapNav("support"),
  profile: "document.getElementById('profileBtn').click()",
  calendar: "document.getElementById('calBtn').click()",
  alfie: "document.getElementById('alfieBtn').click()",
  run: tapNav("activities") + "; document.querySelector('#view .lg-row').click()",
  session: "document.getElementById('viewSession').click()",
  manage: tapNav("plan") + "; document.querySelector('#view .pa-tile[data-pact=\"manage\"]').click()",
};

before(async () => {
  server = createServer((req, res) => {
    // The app is one file. Everything else 404s — including sw.js, so no service worker serves an old build.
    if ((req.url || "/").split("?")[0] === "/") { res.writeHead(200, { "content-type": "text/html; charset=utf-8" }); res.end(PAGE); return; }
    res.writeHead(404); res.end();
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", () => r()));
  ORIGIN = "http://127.0.0.1:" + (server.address() as AddressInfo).port;
  s = await openBrowser();
  await s.metrics(375, 812, 2);
  await s.cdp("Emulation.setTimezoneOverride", { timezoneId: "Europe/London" });
  await s.cdp("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "no-preference" }] });
  const path = "../tools/store-shots.mjs";
  const tool = await import(path);
  await s.cdp("Page.enable");
  await s.cdp("Page.addScriptToEvaluateOnNewDocument", { source: tool.CLOCK });
  await s.ev("location.href = " + JSON.stringify(ORIGIN + "/?v=1"));
  await waitFor("location.search === '?v=1' && document.readyState === 'complete' && typeof tourDefs === 'function'", 15000, "the first load");
  await ev(tool.SEED);
  await boot(2);
  await ev(tool.RUNS);
  // The real thing under test: a runner who has used the app for weeks, on a build where the tours are new.
  await ev("(() => { localStorage.removeItem('interun_tour_seen_v1'); return 1; })()");
});
after(() => { try { s && s.close(); } catch (e) {} try { server && server.close(); } catch (e) {} });

test("an existing runner meets Today's tour once — after the share offer, never on top of it", async () => {
  await boot(3);
  assert.equal(await ev("localStorage.getItem('interun_tour_seen_v1')"), null, "the seen store was not empty");
  assert.ok(await ev("profile.personalized && state.logged.length > 5"), "the runner is not an existing runner");
  // Friday's run is two days old, so Today offers to share it first; the tour waits under it.
  await waitFor("document.getElementById('soLater')", 4000, "the share offer");
  await sleep(1600);
  assert.equal(await ev("tourUp()"), false, "the tour opened on top of the share offer");
  await ev("document.getElementById('soLater').click()");
  await waitFor("TOUR && TOUR.id === 'today'", 3000, "Today's tour after the share offer closed");
  assert.ok(await ev("JSON.parse(localStorage.getItem('interun_tour_seen_v1')).today"), "the tour is not remembered as seen");
  assert.equal(await ev("document.querySelector('.app').inert"), true, "the page behind the tour is still live");
  await ev("document.getElementById('tourSkip').click()");
  assert.equal(await ev("tourUp() || document.querySelector('.app').inert"), false, "Skip left the tour or the inert page behind");
  // Away and back: not again.
  await ev(onlyUnseen());
  await ev(tapNav("plan"));
  await sleep(300);
  await ev(tapNav("today"));
  await sleep(1700);
  assert.equal(await ev("tourUp()"), false, "Today's tour showed a second time");
});

test("every step of every tour points at a part that is really on its screen", async () => {
  for (const id of IDS) assert.ok(OPEN[id], "the " + id + " tour has no way in listed in OPEN");
  for (const id of IDS) {
    await ev(RESET);
    await ev(onlyUnseen(id));
    // A sheet or a sub-screen is reached through the screen it belongs to, as a runner reaches it.
    for (const part of OPEN[id]!.split("; ")) { await ev("(() => { " + part + "; return 1; })()"); await sleep(350); }
    await waitFor("TOUR && TOUR.id === '" + id + "'", 4000, "the " + id + " tour to open");
    const n = await ev("TOUR.steps.length");
    const missing = await ev("JSON.stringify(tourDefs()['" + id + "'].steps.filter((st) => !tourEls(st).length).map((st) => st.h))");
    const where = await ev("JSON.stringify({ screen: state.screen, tab: state.tab, selDay: state.selDay, today: TODAY_DOW, sheet: SHEET_CTX && SHEET_CTX.sess && SHEET_CTX.sess.title })");
    assert.equal(n, DEFS[id]!.steps.length, id + ": steps with nothing on screen were dropped: " + missing + " " + where);
    for (let i = 0; i < n; i++) {
      await sleep(60);
      const m = await ev(`(() => {
        const st = TOUR.steps[TOUR.i], els = tourEls(st), u = tourUnion(els);
        // ⚠️ THE WINDOW AND THE CARD GLIDE (.28 s), so a rectangle read now is somewhere on the way. Their inline styles are
        // where they are going — the position the runner sees once it settles.
        const ho = document.getElementById("tourHole"), co = document.getElementById("tourCard"), cb = co.getBoundingClientRect();
        const h = { left: parseFloat(ho.style.left), top: parseFloat(ho.style.top) };
        h.right = h.left + parseFloat(ho.style.width); h.bottom = h.top + parseFloat(ho.style.height); h.height = h.bottom - h.top;
        const c = { left: cb.left, right: cb.right, top: parseFloat(co.style.top) }; c.bottom = c.top + co.offsetHeight;
        const ix = Math.max(0, Math.min(h.right, u.right) - Math.max(h.left, u.left)), iy = Math.max(0, Math.min(h.bottom, u.bottom) - Math.max(h.top, u.top));
        const cx = (h.left + h.right) / 2, cy = (h.top + h.bottom) / 2;
        return { h: st.h, i: TOUR.i, lit: ix * iy, holeH: h.height, card: [c.left, c.top, c.right, c.bottom],
          coversCentre: cx > c.left && cx < c.right && cy > c.top && cy < c.bottom,
          heading: document.getElementById("tourH").textContent, overflow: document.documentElement.scrollWidth - innerWidth,
          W: innerWidth, H: innerHeight };
      })()`);
      const at = id + " step " + (i + 1) + " (" + m.h + ")";
      assert.equal(m.i, i, at + ": Next did not move on one step");
      assert.equal(m.heading, DEFS[id]!.steps[i]!.h, at + ": the card shows another step's words");
      assert.ok(m.lit > 0, at + ": the spotlight is not over the part it describes");
      assert.ok(m.card[0] >= 0 && m.card[2] <= m.W && m.card[1] >= 0 && m.card[3] <= m.H, at + ": the card is off the screen " + JSON.stringify(m.card));
      assert.ok(m.overflow <= 0, at + ": the screen scrolls sideways by " + m.overflow + "px");
      // A short part keeps its card beside it; only a part taller than half the screen may sit partly under it.
      if (m.holeH < m.H * 0.5) assert.ok(!m.coversCentre, at + ": the card covers the part it is describing");
      await ev("document.getElementById('tourNext').click()");
    }
    assert.equal(await ev("tourUp()"), false, id + ": Done on the last step did not close the tour");
    assert.ok(await ev("!!JSON.parse(localStorage.getItem('interun_tour_seen_v1'))['" + id + "']"), id + " was not remembered");
  }
});

test("Next, Back, Skip and Escape work; focus goes in, stays in, and comes back", async () => {
  await ev(RESET);
  await ev(onlyUnseen("plan"));
  await ev("document.getElementById('calBtn').focus(); 1");
  await ev(tapNav("plan"));
  await waitFor("TOUR && TOUR.id === 'plan'", 3000, "the Plan tour");
  for (const b of ["tourSkip", "tourBack", "tourNext"])
    assert.equal(await ev("typeof document.getElementById('" + b + "').onclick"), "function", b + " is not wired");
  assert.equal(await ev("document.activeElement.id"), "tourNext", "focus did not go into the tour");
  assert.equal(await ev("document.getElementById('tourBack').hidden"), true, "Back shows on the first step");
  await ev("document.getElementById('tourNext').click()");
  assert.equal(await ev("TOUR.i"), 1);
  assert.equal(await ev("document.getElementById('tourBack').hidden"), false, "Back is missing after the first step");
  await ev("document.getElementById('tourBack').click()");
  assert.equal(await ev("TOUR.i"), 0, "Back did not go back");
  // Tab goes round the card's own buttons and never out of it.
  const tab = (shift: boolean) => ev("(() => { document.getElementById('tourOv').dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', shiftKey: " + shift + ", bubbles: true, cancelable: true })); return document.activeElement.id; })()");
  assert.equal(await tab(false), "tourSkip", "Tab from the last button left the tour");
  assert.equal(await tab(true), "tourNext", "Shift-Tab from the first button left the tour");
  // The last step says Done and offers no Skip.
  await ev("TOUR.i = TOUR.steps.length - 2; document.getElementById('tourNext').click(); 1");
  assert.equal(await ev("document.getElementById('tourNext').textContent"), "Done");
  assert.equal(await ev("document.getElementById('tourSkip').style.visibility"), "hidden");
  await ev("document.getElementById('tourOv').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); 1");
  assert.equal(await ev("tourUp()"), false, "Escape did not close the tour");
  assert.equal(await ev("document.querySelector('.app').inert"), false, "the page stayed inert after the tour");
  assert.equal(await ev("document.activeElement.id || document.activeElement.tagName"), "calBtn", "focus did not come back to where it was");
});

test("never over plan setup, never during a run, never on top of another pop-up", async () => {
  // Plan setup.
  await ev(RESET);
  await ev(onlyUnseen("today", "plan"));
  await ev("state.screen = 'wizard'; render(); 1");
  await sleep(1700);
  assert.equal(await ev("tourUp()"), false, "a tour opened over the plan setup wizard");
  // A run on the phone or the wrist: refused, and one already up closes when a run starts.
  await ev(RESET);
  await ev(onlyUnseen("plan"));
  // ⚠️ ON THE PLAN SCREEN, so nothing else refuses: asked from Today, tourBlocked('plan') is true for the wrong reason
  // (the wrong screen), and this passed with the run check deleted.
  await ev(tapNav("plan"));
  assert.equal(await ev("tourBlocked('plan')"), false, "the Plan tour is refused on the Plan screen with no run");
  assert.equal(await ev("(() => { LIVE = { started: true, done: false }; const b = tourBlocked('plan'); LIVE = null; return b; })()"), true, "allowed during a phone run");
  assert.equal(await ev("(() => { const w = WATCH_LIVE; WATCH_LIVE = { state: 'running' }; const b = tourBlocked('plan'); WATCH_LIVE = w; return b; })()"), true, "allowed during a watch run");
  await waitFor("TOUR && TOUR.id === 'plan'", 3000, "the Plan tour");
  assert.equal(await ev("(() => { LIVE = { started: true, done: false }; tourOnRender(); const up = tourUp(); LIVE = null; return up; })()"), false, "a run starting left the tour up");
  // Another pop-up: the sessions guide, then an ordinary sheet. Each holds the tour back and hands over on closing.
  await ev(RESET);
  await ev(onlyUnseen("plan"));
  await ev("openSessionGuide(GUIDE_EXAMPLE, {}); 1");
  await ev(tapNav("plan"));
  await sleep(1700);
  assert.equal(await ev("tourUp()"), false, "the tour opened on top of the sessions guide");
  await ev("closeGuide(); 1");
  await waitFor("TOUR && TOUR.id === 'plan'", 3000, "the tour once the guide closed");
  await ev("closeTour(); 1");
  await ev(RESET);
  await ev(onlyUnseen("plan"));
  await ev(tapNav("plan"));
  await ev("openPauseSheet(); 1");
  await sleep(1700);
  assert.equal(await ev("tourUp()"), false, "the tour opened on top of a sheet");
  await ev("closeSheet(); 1");
  await waitFor("TOUR && TOUR.id === 'plan'", 3000, "the tour once the sheet closed");
  // And while a tour is up, Today's own pop-ups wait.
  await ev(RESET);
  await ev(onlyUnseen("today"));
  await ev(OPEN.today!.split("; ")[0]! + "; 1"); await sleep(300); await ev(tapNav("today") + "; 1");
  await waitFor("TOUR && TOUR.id === 'today'", 3000, "Today's tour");
  assert.equal(await ev("shareOfferBlocked()"), true, "the share offer would open over the tour");
  await ev("localStorage.removeItem('interun_guide_seen'); maybeAutoGuide(); 1");
  await sleep(800);
  assert.equal(await ev("!!GUIDE"), false, "the sessions guide opened over the tour");
  await ev("localStorage.setItem('interun_guide_seen', '1'); closeTour(); 1");
});

test("Support's Replay the screen tours brings every tour back, starting with Support's", async () => {
  await ev(RESET);
  await ev(onlyUnseen());
  await ev(tapNav("support"));
  await sleep(300);
  assert.equal(await ev("typeof document.getElementById('tourReplay').onclick"), "function", "Replay is not wired");
  assert.ok(!(await ev("document.getElementById('tourReplay').innerText")).includes("undefined"), "the row prints undefined");
  await ev("document.getElementById('tourReplay').click()");
  assert.equal(await ev("localStorage.getItem('interun_tour_seen_v1')"), null, "the seen store was not cleared");
  await waitFor("TOUR && TOUR.id === 'support'", 3000, "Support's tour after Replay");
  await ev("closeTour(); 1");
});

test("16px text and 44px buttons; with Reduce Motion on, nothing animates", async () => {
  await ev(RESET);
  await ev(onlyUnseen("plan"));
  await ev(tapNav("plan"));
  await waitFor("TOUR && TOUR.id === 'plan'", 3000, "the Plan tour");
  await ev("document.getElementById('tourNext').click(); 1");
  const sz = await ev(`(() => ["tourB", "tourSkip", "tourBack", "tourNext"].map((id) => {
    const e = document.getElementById(id); return [id, parseFloat(getComputedStyle(e).fontSize), e.getBoundingClientRect().height]; }))()`);
  for (const [id, font, h] of sz) {
    assert.ok(font >= 16, id + " is " + font + "px");
    if (id !== "tourB") assert.ok(h >= 44, id + " is " + h + "px tall");
  }
  assert.equal(await ev("getComputedStyle(document.getElementById('tourOv')).zIndex"), "84");
  assert.equal(await ev("getComputedStyle(document.getElementById('tourCard')).animationName"), "tourIn");
  await s.cdp("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
  assert.equal(await ev("getComputedStyle(document.getElementById('tourCard')).animationName"), "none", "the card still animates");
  // The app's own Reduce Motion rule sets every duration to .001 ms rather than none; either way, no glide.
  const glide = String(await ev("getComputedStyle(document.getElementById('tourHole')).transitionDuration"));
  assert.ok(glide.split(",").every((d) => parseFloat(d) <= 0.01), "the spotlight still glides: " + glide);
  await s.cdp("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "no-preference" }] });
  await ev("closeTour(); 1");
});

/* ---- three things found while building the tours (fixed the same day, his "Fix the three small things") ---------- */

/** Every title the top bar can show: the tabs' headings and every string render() writes into #topTitle. Derived. */
const TITLE_STRINGS = (() => {
  const titles = new Function(APP!.slice(APP!.indexOf("const TITLES = {"), APP!.indexOf("}", APP!.indexOf("const TITLES = {")) + 1) + "\nreturn TITLES;")() as Record<string, string>;
  const r = decomment(fnBody("render"));
  const set = [...r.matchAll(/\$\("topTitle"\)\.textContent = ([^;]+);/g)].flatMap((m) => [...m[1]!.matchAll(/"([^"]+)"/g)].map((x) => x[1]!));
  return { tabs: titles, all: [...new Set([...Object.values(titles), ...set.filter((x) => !/^(community|progress)$/.test(x))])] };
})();

test("the top bar: the title is one line, and the create button is only on the Club's own grid", () => {
  assert.match(CSS, /\n\.topbar \.title \{[^}]*min-width: 0;[^}]*white-space: nowrap;[^}]*overflow: hidden;[^}]*text-overflow: ellipsis;/,
    "the title can fold onto a second line again");
  assert.match(CSS, /\n\.tb-left, \.tb-right \{[^}]*flex: none;/, "the buttons can be squeezed instead of the title");
  const r = decomment(fnBody("render"));
  assert.ok(r.indexOf("syncClubNew();") > 0 && r.indexOf("syncClubNew();") < r.indexOf('if (state.screen === "wizard")'),
    "the create button is synced below a branch that returns, so the Club's sub-pages keep it");
  assert.ok(TITLE_STRINGS.all.length >= 15, "too few titles found: " + TITLE_STRINGS.all.join(", "));
});

test("every title fits its room on one line at 375 wide — the Club with its create button, and its own sub-pages without", async () => {
  await ev(RESET);
  await ev(onlyUnseen());
  const fits = (where: string) => ev(`(() => { const t = document.getElementById("topTitle"), cs = getComputedStyle(t);
    return { where: ${JSON.stringify(where)}, text: t.textContent, cut: t.scrollWidth - t.clientWidth,
      lines: Math.round(t.getBoundingClientRect().height / parseFloat(cs.lineHeight)),
      plus: document.getElementById("clubNewBtn").getBoundingClientRect().width > 0 }; })()`);
  const check = (m: any) => {
    assert.equal(m.lines, 1, m.where + ": \"" + m.text + "\" is on " + m.lines + " lines");
    assert.ok(m.cut <= 0, m.where + ": \"" + m.text + "\" is cut short by " + m.cut + "px");
  };
  // Each tab, opened with its button.
  for (const tab of Object.keys(TITLE_STRINGS.tabs)) {
    await ev(tapNav(tab) + "; 1"); await sleep(250);
    const m = await fits("the " + tab + " tab");
    assert.equal(m.plus, tab === "community", "the create button is " + (m.plus ? "on " : "missing from ") + "the " + tab + " tab");
    check(m);
  }
  // The Club's own pages, reached from the grid (they kept its button before the fix).
  await ev(tapNav("community") + "; 1"); await sleep(250);
  await ev("[...document.querySelectorAll('#view .cm-act')].find((x) => /Edit profile/.test(x.textContent)).click(); 1"); await sleep(250);
  const edit = await fits("the Club's Edit profile");
  assert.equal(edit.plus, false, "the create button followed the runner onto Edit profile");
  check(edit);
  // Every other title the app can set, in the room every screen but the Club's grid has.
  await ev(RESET);
  await ev(tapNav("plan") + "; 1"); await sleep(250);
  for (const text of TITLE_STRINGS.all) {
    await ev("document.getElementById('topTitle').textContent = " + JSON.stringify(text) + "; 1");
    check(await fits("the title \"" + text + "\""));
  }
  await ev(RESET);
});

test("Ask Alfie's \"What Alfie can and cannot do\" gets a line of its own instead of a word a line", async () => {
  await ev(RESET);
  await ev(onlyUnseen());
  await ev("document.getElementById('alfieBtn').click(); 1"); await sleep(300);
  const m = await ev(`(() => { const q = document.querySelector(".alf-limq"), cs = getComputedStyle(q), r = q.getBoundingClientRect();
    return { w: r.width, lines: Math.round(r.height / parseFloat(cs.lineHeight)), summary: q.parentElement.getBoundingClientRect().width }; })()`);
  assert.equal(m.lines, 1, "the question wraps onto " + m.lines + " lines");
  assert.ok(m.w >= m.summary * 0.6, "the question has " + Math.round(m.w) + "px of a " + Math.round(m.summary) + "px row");
  assert.match(CSS, /\n\.alf-limq \{ flex: 1 1 [0-9.]+em;/, "the question shrinks beside the label again instead of wrapping under it");
  await ev(RESET);
});

test("a tap on the welcome-back while the splash is still fading keeps that launch's share offer", async () => {
  // A run from the last two days that has not been offered, and no tour to come first.
  await ev(onlyUnseen());
  await ev("localStorage.removeItem('interun_shareoffer_v1'); 1");
  await s.ev("location.href = " + JSON.stringify(ORIGIN + "/?v=quick"));
  await waitFor("location.search === '?v=quick' && document.readyState === 'complete' && typeof tourDefs === 'function'", 15000, "the page to load");
  // The instant the welcome-back appears — the splash is still in its fade-out above it.
  const tapped = await s.ev(`new Promise((res) => { const iv = setInterval(() => { const w = document.getElementById("welcomeback");
    if (!w) return; clearInterval(iv); const splash = !!document.getElementById("splash"); w.click(); res(splash); }, 15); })`, true);
  assert.equal(tapped, true, "the splash had already gone, so this did not test the quick tap");
  await waitFor("document.getElementById('soLater')", 4000, "the share offer after a quick tap");
  await ev("document.getElementById('soLater').click(); 1");
});
