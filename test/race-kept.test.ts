// R1 (PLAN.md Track R, 2026-12-03) — A CHOSEN RACE SURVIVES EVERY EDIT THAT DOES NOT CHANGE THE GOAL.
//
// The owner: "changing a training preference on the Profile drops the race and the plan's name falls back to Half
// marathon plan". Reproduced in the running app: Hartlepool Half Marathon picked (23 May 2027), a two-week pause moved
// the plan's date to 6 June and left the race's own date behind, and the next save of Training rhythm wrote
// raceEvent: null under a preview that said "Your plan comes out the same either way. Saving is safe." The race rode in a
// hidden form field that the goal card filled only while the plan's date was still the race's own date.
//
// THE RULE HELD HERE: a save changes the race only when the runner changes the goal. A distance and date left as the
// STORED ones keep the stored race, drifted or not; an edited distance or date, or "Change race", clears it.
//
// Lifted from the BUILT page over the real engine (RC): SETUP_TOPICS (the topics are DERIVED from it, so a topic added
// later is covered the day it is added), openProfileEdit, the save button's handler and doSaveProfile from inside the
// real wire(), openProfilePreview, captureSetupFields, restoreSetupFields, draftFromForm with its helpers, and the goal
// card as the screens draw it: viewSetup's own "const secGoal = goalCardWithFinder(…)" statement, refreshGoalBlock,
// raceFinderHtml, raceEventFor, racePick, raceClear, and the save's preview (profileImpact, profileImpactHtml).
// Faked: the page (a small DOM that parses the HTML it is given: ids, values, selected options, and a container that
// drops its fields when its HTML is replaced, as a browser does), the time wheel (one input), the rest of the form's
// markup (drawn from the stored profile, as viewSetup draws it), and everything after the commit.
import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import * as RC from "../web/entry.ts";

const html = readFileSync(fileURLToPath(new URL("../web/app.html", import.meta.url)), "utf8");
const at0 = html.indexOf("function raceEventFor(");
assert.ok(at0 >= 0, "raceEventFor is not in the build — run node web/app.ts");
const SRC = html.slice(html.lastIndexOf("<script>", at0) + 8, html.indexOf("</script>", at0));

/** The source from `from` to the brace that closes the first block opened after it. */
function braced(from: number, what: string): string {
  assert.ok(from >= 0, "no " + what + " in the build");
  let d = 0;
  for (let i = SRC.indexOf("{", from); i < SRC.length; i++) {
    if (SRC[i] === "{") d++;
    else if (SRC[i] === "}") { d--; if (!d) return SRC.slice(from, i + 1); }
  }
  throw new Error("unbalanced braces in " + what);
}
const fnBody = (name: string) => braced(SRC.indexOf("\nfunction " + name + "("), "function " + name);
function constDecl(name: string): string {
  const at = SRC.indexOf("\nconst " + name + " = ");
  assert.ok(at >= 0, "no const " + name + " in the build");
  return SRC.slice(at, SRC.indexOf(";\n", at) + 1);
}
const WIRE_AT = SRC.indexOf("\nfunction wire() {");
function inWire(needle: string): number {
  assert.ok(WIRE_AT >= 0, "no wire() in the build");
  const at = SRC.indexOf(needle, WIRE_AT);
  assert.ok(at > WIRE_AT, needle + " is not in the build");
  assert.equal(SRC.slice(WIRE_AT + 1, at).indexOf("\nfunction "), -1, needle + " is no longer inside wire()");
  return at;
}
const SAVE_HANDLER = braced(inWire('const save = $("saveProfile");'), "the save button's handler") + ";";
const DO_SAVE = braced(inWire("function doSaveProfile() {"), "doSaveProfile");
/** viewSetup's OWN statement that draws the goal card — the arguments the real form hands goalCardWithFinder. */
const SEC_GOAL = (() => {
  const view = fnBody("viewSetup");
  const at = view.indexOf("const secGoal = goalCardWithFinder(");
  assert.ok(at >= 0, "viewSetup no longer draws the goal card through goalCardWithFinder");
  const end = view.indexOf(";\n", at);
  assert.ok(end > at, "the goal card's statement could not be bounded");
  return view.slice(at, end + 1);
})();

const FNS = ["needsPacePrompt", "openPacePrompt", "openProfileEdit", "closeProfileEdit", "openProfilePreview", "closeSheet",
  "dropSheetForm", "captureSetupFields", "restoreSetupFields", "wizFieldVal", "seedSetupDraft", "draftFromForm", "raceEventFor", "raceEventOf",
  "isBeginnerStatus", "goalsForAge", "currentAgeAnswer", "derivedGoalS", "formStartIso",
  "strMinVal", "strLevelVal", "strGoalVal", "kitFromField", "kitToField", "strengthKitOf", "strengthDaysOf", "returnKind",
  "goalCardWithFinder", "goalCardInner", "raceFinderHtml", "raceRowInner", "raceDateLabel", "racePlaceLabel", "raceResultsHtml",
  "parkrunSats", "bRaceEasySats", "parkrunRowsFor", "parkrunRowHtml", // R4: the list offers a parkrun
  // R2: the list no longer waits for a letter — nothing typed shows the popular races, from tomorrow on
  "raceFromIso", "raceRowsHtml",
  "racePick", "raceClear", "raceDraftHold", "raceFinderRedraw", "raceFinderDists", "refreshGoalBlock", "goalNoRaceNow", "goalKindAsked", "isNoRace",
  "targetChosen", "fmtTimeFull", "esc", "profileImpact", "profileImpactHtml",
  // the owner's ruling (race day stays put) and the honest state of a plan that had already moved
  "raceDayFixed", "raceOffDay", "raceBackToDay", "raceFixOpen", "raceFixedRowHtml", "planHeadHtml"];
const CONSTS = ["MONTHS", "DIST_M", "RACE_LABEL", "FINISH_LABEL", "GOAL_BY_STATUS", "STR_DEFAULT_MIN", "STR_DEFAULT_LEVEL", "STR_DEFAULT_GOAL",
  "SETUP_TOPICS", "RACE_BADGE", "RACE_CHIP", "RACE_FINDER", "RACE_POPULAR_FIRST", "RACE_DRAFT_KEYS", "PRIMARY_TYPES"];
/** In the page's own declaration order: a const that reads a later const throws, as it would in the app. */
const CONST_SRC = CONSTS.map((n) => ({ n, at: SRC.indexOf("\nconst " + n + " = ") })).sort((a, b) => a.at - b.at).map((c) => constDecl(c.n)).join("\n");

const TODAY = "2026-12-03";
const HARTLEPOOL = { id: "hartlepool-half-marathon-half-2027-05-23", name: "Hartlepool Half Marathon", dist: "half", date: "2027-05-23",
  city: "Hartlepool", region: "North East", country: "GB" };
/** A regular runner training for the Hartlepool Half, as the app stores one after "Find your race". */
const RUNNER = {
  name: "Sam", avatar: "", status: "regular", goalDist: "half", targetS: 6300, targetSet: true,
  raceDate: "2027-05-23", raceEvent: HARTLEPOOL, startDateIso: "2026-11-16", longRunDay: 6, fitSrc: "recent", recentDistM: 5000,
  recentTimeS: 1500, noRecent: false, easyPaceS: 0, twoKmS: 0, daysPerWeek: 5, volKm: 30, sex: "", strength: true,
  strengthDays: 2, returning: "", personalized: true, bRace: null, age: 40,
  volGrowth: "progressive", hardDays: "balanced", longMax: 0, road: null,
};
/** The same runner after a flow moved the plan's date and left the race's own date behind (a two-week pause). */
const DRIFTED = { ...RUNNER, raceDate: "2027-06-06" };

/* ── a small page ─────────────────────────────────────────────────────────────────────────────────────────────────── */
const VOID = new Set(["input", "br", "hr", "img", "path", "circle", "rect", "line", "polyline", "polygon"]);
const unesc = (s: string) => s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
function page() {
  const dom = { active: null as any, sheetWrites: [] as string[] };
  const make = (tag: string, attrs: Record<string, string>): any => {
    const cls = new Set((attrs.class || "").split(/\s+/).filter(Boolean));
    const el: any = {
      tag, attrs, kids: [] as any[], parent: null, id: attrs.id || "", onclick: null, style: {}, textContent: "", scrolled: false,
      tagName: tag.toUpperCase(),
      classList: { add: (c: string) => { cls.add(c); }, remove: (c: string) => { cls.delete(c); }, contains: (c: string) => cls.has(c) },
      getAttribute: (k: string) => (k in attrs ? attrs[k] : null),
      setAttribute: (k: string, v: string) => { attrs[k] = String(v); },
      click() { if (el.onclick) el.onclick(); },
      focus() { dom.active = el; },
      scrollIntoView() { el.scrolled = true; },
      all(): any[] { const out: any[] = []; const walk = (n: any) => n.kids.forEach((k: any) => { out.push(k); walk(k); }); walk(el); return out; },
      querySelectorAll(sel: string) { return el.all().filter((e: any) => matches(e, sel)); },
      querySelector(sel: string) { return el.querySelectorAll(sel)[0] || null; },
    };
    if (tag === "input" || tag === "textarea" || tag === "button") el.value = attrs.value ?? "";
    Object.defineProperty(el, "innerHTML", {
      set(h: string) { if (el.id === "sheetBody") dom.sheetWrites.push(String(h)); el.kids = []; parseInto(el, String(h)); },
      get() { return ""; },
    });
    return el;
  };
  /** The selectors the lifted code asks for. Anything else fails loudly: this page does not pretend to answer it. */
  const matches = (e: any, sel: string): boolean => {
    if (sel === '[id^="s_"]') return e.id.startsWith("s_");
    const byId = /^#([\w-]+)$/.exec(sel);
    if (byId) return e.id === byId[1];
    assert.fail("the page was asked for something this fake does not draw: " + sel);
  };
  const parseInto = (root: any, h: string) => {
    const stack = [root];
    const re = /<!--[\s\S]*?-->|<(\/?)([a-zA-Z][\w-]*)((?:"[^"]*"|'[^']*'|[^>"'])*)>/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(h))) {
      if (m[2] === undefined) continue;
      const tag = m[2].toLowerCase();
      if (m[1]) { for (let i = stack.length - 1; i > 0; i--) if (stack[i].tag === tag) { stack.length = i; break; } continue; }
      const attrs: Record<string, string> = {};
      for (const a of (m[3] || "").matchAll(/([:\w-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g)) attrs[a[1]!] = unesc(a[2] ?? a[3] ?? a[4] ?? "");
      const el = make(tag, attrs);
      const parent = stack[stack.length - 1];
      el.parent = parent; parent.kids.push(el);
      // A select's value is its selected option's, or its first option's — as a browser reports it.
      if (tag === "option" && parent.tag === "select" && (parent.value === undefined || "selected" in attrs)) parent.value = attrs.value ?? "";
      if (!VOID.has(tag) && !/\/\s*$/.test(m[3] || "")) stack.push(el);
    }
  };
  const root = make("body", {});
  parseInto(root, '<div id="view"></div><div id="sheetOv"><div id="sheetBody"></div></div>');
  const $ = (id: string): any => root.all().find((e: any) => e.id === id) || null;
  const document = {
    getElementById: $,
    querySelectorAll: (sel: string) => root.querySelectorAll(sel),
    querySelector: (sel: string) => root.querySelector(sel),
    get activeElement() { return dom.active; },
  };
  return { dom, $, document, root };
}

const clock = (s: number) => Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
/** The rest of the form, drawn from the STORED profile as viewSetup draws it; only restoreSetupFields puts typed answers back. */
function formRest(p: any): string {
  return '<input class="sel num" id="s_rectime" value="' + (p.noRecent ? "" : clock(p.recentTimeS)) + '">' +
    '<input class="sel num" id="s_2km" value="">' +
    '<input class="sel num" id="s_easypace" value="' + (p.easyPaceS ? clock(p.easyPaceS) : "") + '">' +
    '<input class="sel" id="s_name" value="' + p.name + '">' +
    '<input class="sel" id="s_volume" value="' + (p.volKm || "") + '">' +
    '<select class="sel" id="s_age"><option value="' + (p.age || "") + '" selected></option></select>' +
    '<select class="sel" id="s_sex"><option value="' + (p.sex || "") + '" selected></option></select>' +
    '<input class="sel" id="s_startdate" type="date" value="' + p.startDateIso + '">' +
    '<select class="sel" id="s_longday"><option value="' + p.longRunDay + '" selected></option><option value="5"></option></select>' +
    '<div class="err" id="setupErr" style="display:none"></div>' +
    '<button class="primary" id="saveProfile">Update my plan</button>';
}

const SAME_PLAN = () => ({ summary: { totalWeeks: 20, peakKm: 40 }, weeks: [], notes: [],
  feasibility: { verdict: "achievable" }, paces: { goal: "4:58/km", easy: "6:05/km" } });
function harness(stored: Record<string, unknown>, screen = "profile") {
  const pg = page();
  const seen = { built: [] as any[], committed: 0 };
  const STATE: any = { screen, tab: "today", setupFocus: null };
  const env: Record<string, unknown> = {
    RC, $: pg.$, document: pg.document, STORED: JSON.parse(JSON.stringify(stored)), STATE, FORM_REST: formRest,
    todayIso: () => TODAY,
    isoAdd: (iso: string, n: number) => { const d = new Date(iso + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d; },
    ICON: new Proxy({}, { get: () => "" }), setTimeout: (f: () => void) => { f(); return 0; },
    // The time wheel is one field holding the time, which is all the save reads of it.
    timeWheelHtml: (id: string, value: string) => '<input class="sel num" id="' + id + '" value="' + (value || "") + '">',
    goalWheelStart: () => "1:45:00", bindTimeInput: () => {}, wizGoalInfoPaint: () => {},
    // The Plan card's other parts, which say nothing about the race.
    planActionsHtml: () => "", strengthToggleHtml: () => "", feasibilityWhy: () => "",
    ensureSheet: () => {}, linkFormLabels: () => {}, applySetupFocus: () => {}, wireWhyInputs: () => {},
    slogFlush: () => {}, stretchStop: () => {}, strengthStop: () => {},
    TOUR: null, closeTour: () => {}, maybeTour: () => {}, tourKick: () => {},
    // The REAL preview (profileImpact) over a plan that never changes, so the only row it can show is the race's own.
    // What it is built from is the profile the save read off the form. Every save goes the long way round: the preview
    // replaces the form, and its button puts the form back and saves again.
    applyProfile: (pf: any) => { seen.built.push(pf); return { plan: SAME_PLAN(), raw: { weeks: [] } }; },
    RAW: { weeks: [] },
    adoptPlan: () => { seen.committed++; }, computeToday: () => {}, planDefaultWeek: () => 0, seedDone: () => {},
    restoreTicks: () => {}, todayTicks: () => [], saveProfileStore: () => {}, renderAvatar: () => {},
    commitScheduledTrial: () => {}, planMoment: (commit: () => void, then: () => void) => { commit(); then(); },
    render: () => {}, toastUndo: () => {}, saveDayOverride: () => {}, recompute: () => {},
    PLAN: SAME_PLAN(), SCHEDULED_TRIAL: null, CURRENT_WEEK: 0, TODAY_DOW: 3, DAY_ORDER: ["mon", "tue", "wed", "thu", "fri", "sat", "sun"],
  };
  const body =
    "let profile = STORED, state = STATE, draft = {}, PROFILE_EDIT_OPEN = false, PROFILE_CONFIRMED = false;\n" +
    "let SHEET_CTX = null, LIVE_TARGET = false, WX_SHEET_OPEN = false;\n" +
    CONST_SRC + "\n" + FNS.map(fnBody).join("\n") + "\n" +
    // The form: the goal card through viewSetup's OWN statement, in its real wrapper, then the other fields.
    "function viewSetup() { const p = profile;\n" + SEC_GOAL + "\n" +
    "  return '<div class=\"card setup-card\" id=\"goalCard\"><div id=\"goalBody\">' + secGoal + '</div></div>' + FORM_REST(p); }\n" +
    "function wire() {\n" + SAVE_HANDLER + "\n" + DO_SAVE + "\n}\n" +
    // render()'s setup branch: the whole form as a page, in #view.
    "function showSetupPage() { state.screen = 'setup'; seedSetupDraft(); $('view').innerHTML = viewSetup(); restoreSetupFields(); wire(); }\n" +
    "return { openProfileEdit, closeProfileEdit, showSetupPage, captureSetupFields, refreshGoalBlock, racePick, raceClear, raceBackToDay, raceFixOpen," +
    " raceDayFixed, raceOffDay, planHeadHtml, closeSheet, raceEventFor, goalCardWithFinder, SETUP_TOPICS," +
    " get profile() { return profile; }, get draft() { return draft; }, get editOpen() { return PROFILE_EDIT_OPEN; } };";
  const names = Object.keys(env);
  const api = new Function(...names, body)(...names.map((n) => env[n]));
  /** Tap "Update my plan", then the preview's "Rebuild my plan" — the whole real save, twice through draftFromForm. */
  const save = () => {
    pg.$("saveProfile").click();
    assert.equal(pg.$("setupErr")?.textContent ?? "", "", "the save was refused");
    assert.ok(pg.$("piGo"), "the save did not reach its preview");
    pg.$("piGo").click();
  };
  /** The preview the last save showed. */
  const preview = () => pg.dom.sheetWrites.filter((h) => h.includes('id="piGo"')).pop() || "";
  return { api, $: pg.$, seen, state: STATE, save, preview };
}
const TOPICS = Object.keys(harness(RUNNER).api.SETUP_TOPICS);
/** Every way a section's form is opened and the goal card is drawn before the save. */
const OPENINGS: Record<string, (h: ReturnType<typeof harness>, topic: string) => void> = {
  "the section's sheet": (h, topic) => h.api.openProfileEdit(topic),
  "the sheet, its goal card redrawn from the live fields (a status tap)": (h, topic) => { h.api.openProfileEdit(topic); h.api.refreshGoalBlock(h.api.profile.status); },
  "the full Edit page, left by a tab and come back to": (h, topic) => {
    h.api.showSetupPage(); h.api.captureSetupFields(); h.$("view").innerHTML = ""; h.state.screen = "profile"; h.api.openProfileEdit(topic);
  },
};

test("BLOCKER: every Profile section, saved with a race chosen, keeps the race — on its own day and on a plan that has moved off it", () => {
  assert.ok(TOPICS.length >= 7, "SETUP_TOPICS was not read from the build: " + TOPICS.join(","));
  // R6 (2026-12-11): "rhythm" and "context" became Manage plan's one-question topics (days, builds, strength, back).
  for (const t of ["goal", "days", "builds", "strength", "back", "fitness", "you"]) assert.ok(TOPICS.includes(t), "no " + t + " topic — this test no longer covers the Profile's rows");
  let saves = 0;
  for (const [label, stored] of [["on its own day", RUNNER], ["after the plan's date moved", DRIFTED]] as const) {
    for (const topic of TOPICS) {
      for (const [how, open] of Object.entries(OPENINGS)) {
        const h = harness(stored);
        open(h, topic);
        const where = topic + ", " + how + ", " + label;
        assert.equal(h.$("s_date").value, stored.raceDate, "the form did not open on the plan's own date (" + where + ")");
        // The exact edit the owner made: another answer changed, the goal left alone.
        h.$("s_longday").value = "5";
        h.save();
        assert.equal(h.seen.committed, 1, "nothing was saved (" + where + ")");
        assert.equal(h.api.profile.longRunDay, 5, "the edit itself was lost (" + where + ")");
        assert.deepEqual(h.api.profile.raceEvent, HARTLEPOOL, "THE RACE WAS LOST by a save that did not touch the goal (" + where + ")");
        assert.equal(h.api.profile.raceDate, stored.raceDate, "the save moved the plan's date (" + where + ")");
        assert.deepEqual(h.seen.built[0].raceEvent, HARTLEPOOL, "the preview was built without the race (" + where + ")");
        assert.ok(!/Your race/.test(h.preview()), "the preview reports a change of race that did not happen (" + where + ")");
        saves++;
      }
    }
  }
  assert.equal(saves, TOPICS.length * Object.keys(OPENINGS).length * 2, "a case was skipped");
});

test("BLOCKER: the race goes only when the runner changes the goal — a new date, a new distance, or Change race", () => {
  for (const [label, stored] of [["on its own day", RUNNER], ["after the plan's date moved", DRIFTED]] as const) {
    // Change race: the finder comes back with the distance and date on show, and the save keeps no race.
    const c = harness(stored);
    c.api.openProfileEdit("goal");
    assert.notEqual(c.$("s_raceevent").value, "", "the chosen race is not in the form (" + label + ")");
    c.api.raceClear();
    assert.equal(c.$("s_raceevent").value, "", "Change race left the race in the form (" + label + ")");
    assert.ok(c.$("rfQ"), "Change race did not bring the search back (" + label + ")");
    c.save();
    // ...and the preview names it before anything is saved: the race is not an engine input, so nothing else could.
    assert.match(c.preview(), /<span class="pi-l">Your race<\/span><span class="pi-v"><s>Hartlepool Half Marathon<\/s> <b>None chosen<\/b>/,
      "a save that takes the race off does not say so in its preview (" + label + ")");
    assert.ok(!/Saving is safe/.test(c.preview()), "a save that takes the race off is described as changing nothing (" + label + ")");
    assert.equal(c.api.profile.raceEvent, null, "a race the runner took off was saved (" + label + ")");
    assert.equal(c.api.profile.raceDate, stored.raceDate, "taking the race off moved the date (" + label + ")");
    // A date or a distance the runner changed themselves (reachable once the race is off, or on the full form).
    for (const [field, value] of [["s_date", "2027-07-04"], ["s_dist", "10k"]] as const) {
      const h = harness(stored);
      h.api.openProfileEdit("goal");
      h.$(field).value = value;
      h.save();
      assert.equal(h.api.profile.raceEvent, null, "a race was kept after the runner changed " + field + " (" + label + ")");
    }
  }
  // Moved back onto the race's own day by hand, a drifted race is simply that race again.
  const back = harness(DRIFTED);
  back.api.openProfileEdit("goal");
  back.$("s_date").value = HARTLEPOOL.date;
  back.save();
  assert.deepEqual(back.api.profile.raceEvent, HARTLEPOOL, "the race was lost when its own date was put back");
  assert.equal(back.api.profile.raceDate, HARTLEPOOL.date);
});

test("the goal card shows a kept race and says when the plan has moved off its day; the wizard never inherits one", () => {
  const dists = ["5k", "10k", "half", "marathon"];
  const on = harness(RUNNER);
  const aligned = on.api.goalCardWithFinder("regular", { dist: "half", date: "2027-05-23", target: "1:45:00", raceEvent: HARTLEPOOL });
  assert.match(aligned, /class="rf-row rf-chosen"/, "a race on its own day is not shown as chosen");
  assert.ok(!/id="rfOff"/.test(aligned), "a race on its own day is flagged as moved");
  assert.match(aligned, /Your plan will be called <b>Hartlepool Half Marathon Plan<\/b>/);
  const off = harness(DRIFTED);
  const drifted = off.api.goalCardWithFinder("regular", { dist: "half", date: "2027-06-06", target: "1:45:00", raceEvent: HARTLEPOOL });
  assert.match(drifted, /class="rf-row rf-chosen"/, "the stored race on a moved plan is shown as an empty finder — the next save reads that as no race");
  assert.match(drifted, /id="rfOff"[^>]*>Your plan now builds to <b>Sun 6 Jun 2027<\/b>, which is not this race’s day \(Sun 23 May 2027\)\./,
    "a plan that has moved off its race's day does not say so, in dates");
  assert.match(drifted, /id="s_raceevent" value="\{&quot;id&quot;:&quot;hartlepool/, "the kept race is not in the hidden field the save reads");
  assert.match(drifted, /class="q rf-hide rf-field"/, "the distance and date questions stand beside a race that sets them");
  // The hidden field is INSIDE the race's question — chosen, moved, or still being searched for — so the profile page's
  // Goal row owns that question (SETUP_TOPICS.goal) and shows the race instead of hiding it (applySetupFocus hides every
  // question holding none of its topic's fields: with a race chosen the row showed a target time and nothing else).
  const searching = off.api.goalCardWithFinder("regular", { dist: "half", date: "2027-07-04", target: "", raceEvent: "" });
  for (const [what, card] of [["chosen", aligned], ["moved", drifted], ["searched for", searching]] as const) {
    const pg = page();
    pg.$("view").innerHTML = card;
    const field = pg.$("s_raceevent");
    assert.ok(field, "the race's field is not in the card (" + what + ")");
    let q = field.parent;
    while (q && !/(^| )q( |$)/.test(q.attrs.class || "")) q = q.parent;
    assert.ok(q && /(^| )rf-q( |$)/.test(q.attrs.class), "the race's field is outside its question, so the Goal row hides the race (" + what + ")");
  }
  assert.ok(off.api.SETUP_TOPICS.goal.includes("s_raceevent"), "the Goal row does not own the race's question");
  // Any other date or distance in the form is the runner's own edit: the finder, not the race.
  for (const cur of [{ dist: "half", date: "2027-07-04" }, { dist: "10k", date: "2027-06-06" }]) {
    const edited = off.api.goalCardWithFinder("regular", { ...cur, target: "", raceEvent: HARTLEPOOL });
    assert.match(edited, /id="rfQ" type="search"/, "a race is shown as chosen after the runner changed its " + JSON.stringify(cur));
  }
  // The save's rule, asked directly (the card asks the same function about its own race).
  assert.deepEqual(off.api.raceEventFor(false, "half", "2027-06-06", HARTLEPOOL), HARTLEPOOL);
  assert.equal(off.api.raceEventFor(false, "half", "2027-07-04", HARTLEPOOL), null);
  assert.equal(off.api.raceEventFor(false, "half", "2027-06-06", { ...HARTLEPOOL, name: "Another Half", id: "x" }), null, "a race that is not the stored one was kept on the stored date");
  assert.equal(off.api.raceEventFor(true, "half", "2027-06-06", HARTLEPOOL), null, "a plan with no race kept a race");
  // A new plan (the wizard) never inherits the old plan's race, whatever its dates.
  const wiz = harness(DRIFTED, "wizard");
  assert.equal(wiz.api.raceEventFor(false, "half", "2027-06-06", HARTLEPOOL), null, "the wizard inherited the old plan's race");
  assert.deepEqual(wiz.api.raceEventFor(false, "half", "2027-05-23", HARTLEPOOL), HARTLEPOOL, "the wizard dropped a race picked for this goal");
  assert.ok(dists.includes(HARTLEPOOL.dist));
});

test("BLOCKER: a race taken off or picked in a sheet that is closed WITHOUT saving is forgotten with the sheet", () => {
  // Measured in the app before the fix: Goal, Change race, close the sheet, open Training rhythm, save — the race gone.
  const another = (RC as any).RACE_DIRECTORY.find((r: any) => r.dist === "half" && r.id !== HARTLEPOOL.id && r.date > TODAY);
  assert.ok(another, "the directory has no second half marathon to pick");
  for (const [label, stored] of [["on its own day", RUNNER], ["after the plan's date moved", DRIFTED]] as const) {
    for (const [what, act] of [["Change race", (h: any) => h.api.raceClear()], ["another race picked", (h: any) => h.api.racePick(another.id)]] as const) {
      for (const topic of TOPICS) {
        const h = harness(stored);
        h.api.openProfileEdit("goal");
        act(h);
        assert.notEqual(h.$("s_raceevent").value, JSON.stringify(HARTLEPOOL), "the finder did nothing — this test no longer covers the trap (" + what + ")");
        h.api.closeSheet();                       // the X: the runner changed their mind
        assert.equal(h.$("s_raceevent"), null, "the closed sheet kept the form");
        h.api.openProfileEdit(topic);
        const where = what + ", then " + topic + ", " + label;
        assert.equal(h.$("s_raceevent").value, JSON.stringify(HARTLEPOOL), "an abandoned change of race came back in the next form (" + where + ")");
        assert.equal(h.$("s_date").value, stored.raceDate, "an abandoned pick's date came back in the next form (" + where + ")");
        h.$("s_longday").value = "5";
        h.save();
        assert.deepEqual(h.api.profile.raceEvent, HARTLEPOOL, "THE RACE WAS LOST to a change the runner abandoned (" + where + ")");
        assert.equal(h.api.profile.raceDate, stored.raceDate, "an abandoned pick moved the plan's date (" + where + ")");
        assert.ok(!/Your race/.test(h.preview()), "the preview reports a change of race the runner abandoned (" + where + ")");
      }
    }
  }
  // The same change SAVED is kept: the preview's button puts the form back with the finder's answer in it.
  const h = harness(RUNNER);
  h.api.openProfileEdit("goal");
  h.api.racePick(another.id);
  h.save();
  assert.equal(h.api.profile.raceEvent.id, another.id, "a race picked and saved was not kept");
  assert.equal(h.api.profile.raceDate, another.date, "a picked race did not set the plan's date");
  assert.match(h.preview(), /<span class="pi-l">Your race<\/span><span class="pi-v"><s>Hartlepool Half Marathon<\/s> <b>/, "a save that changes the race does not name both in its preview");
  // And on the full Edit page a pick survives a trip to another tab (the nav captures the form), as every answer does.
  const f = harness(RUNNER);
  f.api.showSetupPage();
  f.api.racePick(another.id);
  f.api.captureSetupFields(); f.$("view").innerHTML = ""; f.state.screen = "profile";
  f.api.showSetupPage();
  assert.equal(JSON.parse(f.$("s_raceevent").value).id, another.id, "a race picked on the full page was lost by a trip to another tab");
  // What the form held BEFORE the sheet is what comes back: a race picked on the full page and carried off it by a tab
  // (captured, so the draft holds it), then "Change race" in a sheet that is closed, is that picked race again.
  const kept = harness(RUNNER);
  kept.api.showSetupPage();
  kept.api.racePick(another.id);
  kept.api.captureSetupFields(); kept.$("view").innerHTML = ""; kept.state.screen = "profile";
  kept.api.openProfileEdit("goal");
  assert.equal(JSON.parse(kept.$("s_raceevent").value).id, another.id, "the sheet did not open on the answers the full page left");
  kept.api.raceClear();
  kept.api.closeSheet();
  kept.api.openProfileEdit("days");
  assert.equal(JSON.parse(kept.$("s_raceevent").value || "{}").id, another.id, "closing the sheet lost the answer the draft held before it");
  assert.equal(kept.$("s_date").value, another.date);
  // "Show every question" (applySetupFocus's own three steps): the sheet's form is captured, THEN closed, and the pick
  // goes with the runner to the full page — a capture is the runner's answers as they stand, so nothing is put back.
  const all = harness(RUNNER);
  all.api.openProfileEdit("goal");
  all.api.racePick(another.id);
  all.api.captureSetupFields(); all.api.closeProfileEdit(); all.api.showSetupPage();
  assert.equal(JSON.parse(all.$("s_raceevent").value).id, another.id, "Show every question lost the race picked in the sheet");
  assert.equal(all.$("s_date").value, another.date, "Show every question lost the picked race's date");
});

test("BLOCKER: a plan that had ALREADY moved off its race's day says so, and ends in the runner's choice — never a change of its own", () => {
  // Before race day was held, a pause could leave "Hartlepool Half Marathon Plan" beside 6 June. That state is on
  // phones already; the standing rule is that the app may observe and propose, never change a plan by itself.
  const G = { race: "Half marathon", target: "1:45:00", raceDate: "6 Jun 2027" }, S = { structuredWeeks: 20, peakKm: 40 };
  const off = harness(DRIFTED), on = harness(RUNNER);
  assert.deepEqual(off.api.raceOffDay(), HARTLEPOOL); assert.equal(on.api.raceOffDay(), null);
  // The Plan card: both dates, in words, on a line whose tap opens the goal.
  const head = off.api.planHeadHtml(G, S);
  const line = (head.match(/<button type="button" class="plan-raceoff" data-racefix="goal">[\s\S]*?<\/button>/) || [""])[0];
  assert.ok(line, "the Plan card shows a moved plan under its race's name with nothing said");
  assert.ok(line.includes("6 Jun 2027 is not Hartlepool Half Marathon’s day") && line.includes("Sun 23 May 2027"), "the line does not give both dates: " + line);
  assert.ok(head.indexOf("plan-raceoff") > head.indexOf('class="when"'), "the line is not under the date it is about");
  assert.ok(!/plan-raceoff/.test(on.api.planHeadHtml({ ...G, raceDate: "23 May 2027" }, S)), "a plan on its race's day is flagged as moved");
  assert.ok(!/plan-raceoff/.test(harness({ ...DRIFTED, raceEvent: null }).api.planHeadHtml(G, S)), "a plan with no named race is flagged");
  // "Change my race" / "Sort it out" open the goal, the row that owns the race (one delegated listener, added once).
  const wire = fnBody("wireRaceFinder");
  assert.match(wire, /if \(tg\.closest\("\[data-racefix\]"\)\) \{ raceFixOpen\(\); return; \}/, "nothing answers a tap on Change my race");
  assert.match(wire, /if \(tg\.closest\("\[data-rfback\]"\)\) \{ raceBackToDay\(\); return; \}/, "nothing answers a tap on Move my plan to race day");
  off.api.raceFixOpen();
  assert.equal(off.state.setupFocus, "goal", "Change my race does not open the goal");
  assert.ok(off.api.SETUP_TOPICS[off.state.setupFocus].includes("s_raceevent"), "the row it opens does not own the race");
  // The goal card: the note, and the two ways out. Neither is taken for the runner.
  const card = off.api.goalCardWithFinder("regular", { dist: "half", date: "2027-06-06", target: "1:45:00", raceEvent: HARTLEPOOL });
  assert.match(card, /<button type="button" class="mini-btn" data-rfback>Move my plan to race day<\/button><button type="button" class="mini-btn" data-rfchange>Change race<\/button>/,
    "a moved plan does not end in the two choices");
  assert.match(card, /Nothing changes until you choose\./);
  // Move my plan to race day: the form's date becomes the race's own, the card is that race again, and the SAVE moves the plan.
  assert.equal(off.$("s_date").value, "2027-06-06");
  off.api.raceBackToDay();
  assert.equal(off.$("s_date").value, HARTLEPOOL.date, "Move my plan to race day did not set the race's own date");
  assert.equal(off.api.profile.raceDate, "2027-06-06", "the plan moved before the runner saved");
  assert.equal(off.$("rfOff"), null, "the card still says the plan is off race day");
  off.save();
  assert.equal(off.api.profile.raceDate, HARTLEPOOL.date, "the plan is not back on race day");
  assert.deepEqual(off.api.profile.raceEvent, HARTLEPOOL, "putting the plan back on race day lost the race");
  assert.ok(!/Your race/.test(off.preview()), "putting the plan back on race day reads as a change of race");
  assert.equal(off.api.raceOffDay(), null);
  // Tapped and then abandoned (the sheet closed), it is forgotten like any other answer typed there.
  const ab = harness(DRIFTED);
  ab.api.openProfileEdit("goal"); ab.api.raceBackToDay(); ab.api.closeSheet();
  ab.api.openProfileEdit("days");
  assert.equal(ab.$("s_date").value, "2027-06-06", "an abandoned move to race day came back in the next form");
  // A race whose own day has passed cannot be gone back to: the card says so and offers only the change of race.
  const gone = harness({ ...DRIFTED, raceEvent: { ...HARTLEPOOL, date: "2026-11-01" } });
  const late = gone.api.goalCardWithFinder("regular", { dist: "half", date: "2027-06-06", target: "1:45:00", raceEvent: { ...HARTLEPOOL, date: "2026-11-01" } });
  assert.match(late, /That day has passed\./, "a race whose day has passed is not said to have");
  assert.ok(!/data-rfback/.test(late) && /data-rfchange/.test(late), "a race whose day has passed is offered as a day to move the plan to");
  gone.api.openProfileEdit("goal"); gone.api.raceBackToDay();
  assert.equal(gone.$("s_date").value, "2027-06-06", "the plan's date was set to a day that has passed");
});
