import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

/**
 * SHARING AFTER A RUN (owner, 2026-11-24).
 *
 *  3. "At the end of the session, the next time i open the app I should get the option of sharing the run to socials
 *     as a pop up." — maybeShareOffer / openShareOffer, once per run, remembered (interun_shareoffer_v1).
 *  4. "Once, I have shared the session to one social media or to Inte-Club, as soon as I come out of Inte-Club it
 *     takes me back to the plan page. I want the user to be able to then have the opportunity to keep sharing to
 *     socials until they decide to come out of it." — the studio is PARKED behind the club editor, not closed, and
 *     comes back with the destinations up and Inte-Club ticked.
 *
 * Driven through the real functions lifted from the built page.
 */

const html = readFileSync(new URL("../web/app.html", import.meta.url), "utf8");
const SRC = (() => {
  const at = html.indexOf("function maybeShareOffer(");
  assert.ok(at > 0, "maybeShareOffer is not in the build — run node web/app.ts");
  return html.slice(html.lastIndexOf("<script>", at) + 8, html.indexOf("</script>", at));
})();
function body(name: string): string {
  const at = SRC.indexOf("\nfunction " + name + "(");
  assert.ok(at >= 0, "no function " + name + " in the build");
  let d = 0;
  for (let i = SRC.indexOf("{", at); i < SRC.length; i++) {
    if (SRC[i] === "{") d++;
    else if (SRC[i] === "}" && --d === 0) return SRC.slice(at + 1, i + 1);
  }
  throw new Error("unbalanced braces in " + name);
}
const decomment = (s: string) => s.replace(/^\s*\/\*[\s\S]*?\*\//gm, " ").replace(/(^|[^:'"\\])\/\/[^\n]*/g, "$1 ");
function lift(names: string[], scope: Record<string, unknown>): Record<string, any> {
  const keys = Object.keys(scope);
  return new Function(...keys, names.map(body).join("\n") + "\nreturn {" + names.join(",") + "};")(...keys.map((k) => scope[k]));
}
const isoAdd = (iso: string, n: number) => new Date(Date.parse(iso + "T00:00:00Z") + n * 86400000);

/** A tiny localStorage and the world the offer reads. */
function world(runs: Record<string, unknown>[], extra: Record<string, unknown> = {}) {
  const store: Record<string, string> = {};
  const state: Record<string, unknown> = { tab: "today", screen: null, logged: runs, trialPending: false };
  const scope: Record<string, unknown> = Object.assign({
    localStorage: { getItem: (k: string) => (k in store ? store[k] : null), setItem: (k: string, v: string) => { store[k] = v; } },
    SHAREOFFER_KEY: "interun_shareoffer_v1", SHARE_OFFER_HOLD: {}, LIVE: null, state,
    todayIso: () => "2026-11-24", isoAdd,
  }, extra);
  const api = lift(["loadShareOffer", "shareOfferMark", "shareOfferCandidates"], scope);
  return { api, store, state, scope, marks: () => JSON.parse(store.interun_shareoffer_v1 || "{}") };
}
const RUN = (id: string, dateIso: string, more: Record<string, unknown> = {}) =>
  Object.assign({ id, dateIso, distKm: 5.2, t: "Easy run", dist: "5.20 km", time: "29:10", pace: "5:36 /km" }, more);

test("the newest recent run is offered; old, simulated, hand-added and empty ones never are", () => {
  const w = world([
    RUN("a", "2026-11-24"), RUN("b", "2026-11-23"), RUN("old", "2026-11-20"),
    RUN("sim", "2026-11-24", { sim: true }), RUN("hand", "2026-11-24", { manual: true }), RUN("zero", "2026-11-24", { distKm: 0 }),
  ]);
  assert.deepEqual(w.api.shareOfferCandidates().map((r: { id: string }) => r.id), ["a", "b"]);
});

test("BLOCKER: a run is asked about once — shown counts, declined is kept, and shared is never offered", () => {
  const w = world([RUN("a", "2026-11-24"), RUN("b", "2026-11-23"), RUN("c", "2026-11-22")]);
  w.api.shareOfferMark({ id: "a" }, "offered");
  w.api.shareOfferMark({ id: "b" }, "declined");
  w.api.shareOfferMark({ id: "c" }, "shared");
  assert.deepEqual(w.api.shareOfferCandidates(), []);
  // "shared" is final: a later showing cannot downgrade it.
  w.api.shareOfferMark({ id: "c" }, "offered");
  assert.equal(w.marks().c, "shared");
  // Kept small.
  for (let i = 0; i < 80; i++) w.api.shareOfferMark({ id: "r" + i }, "offered");
  assert.ok(Object.keys(w.marks()).length <= 60, "the store grows for ever");
});

test("BLOCKER: the finish screen's run waits for the next open, and is held only until the app goes away", () => {
  const w = world([RUN("fresh", "2026-11-24")], { SHARE_OFFER_HOLD: { fresh: 1 } });
  assert.deepEqual(w.api.shareOfferCandidates(), [], "the offer popped up the moment Done was tapped");
  const save = decomment(body("saveLiveSession"));
  assert.match(save, /SHARE_OFFER_HOLD\[rec\.id\] = 1;/, "a phone run's own finish screen is not counted as its share moment");
  const vis = /document\.addEventListener\("visibilitychange", \(\) => \{[^\n]*\}\);/.exec(SRC);
  assert.ok(vis, "the app's resume handler has moved");
  assert.match(vis![0], /if \(document\.hidden\) \{[^}]*SHARE_OFFER_HOLD = \{\};/, "the hold outlives the app going away");
  assert.match(vis![0], /maybeShareOffer\(\);/, "opening the app again does not offer the run");
});

test("a run shared from the finish screen before it was saved is still never offered", () => {
  const LIVE = { summary: {} as Record<string, unknown> };
  const w = world([], { LIVE });
  // The studio's run is a stand-in (liveCompleteRun) until it is saved: the answer waits on the summary.
  w.api.shareOfferMark({ id: "run-standin" }, "shared");
  assert.equal(LIVE.summary.shareMark, "shared");
  assert.match(decomment(body("saveLiveSession")), /if \(sm\.shareMark\) shareOfferMark\(rec, sm\.shareMark\);/,
    "the saved run does not inherit the share made before it was saved");
});

test("never over anything: another sheet, a run, the finish screen, the studio, or a tab other than Today", () => {
  const on = (id: string) => ({ classList: { contains: () => true }, id });
  const blocked = (o: Record<string, unknown>) => {
    const state = Object.assign({ tab: "today", screen: null, trialPending: false }, o.state || {});
    const els = (o.els || {}) as Record<string, unknown>;
    return (lift(["shareOfferBlocked"], {
      state, $: (id: string) => els[id] || null, GUIDE: null, EXTRAS: null, STUDIO: o.STUDIO || null,
      liveRunning: () => !!o.running, LIVE: o.LIVE || null, TOUR: o.TOUR || null,
    }).shareOfferBlocked as () => boolean)();
  };
  assert.equal(blocked({}), false);
  assert.equal(blocked({ state: { tab: "plan" } }), true);
  assert.equal(blocked({ state: { screen: "runview" } }), true);
  assert.equal(blocked({ els: { sheetOv: on("sheetOv") } }), true);
  assert.equal(blocked({ els: { welcomeback: {} } }), true);
  assert.equal(blocked({ running: true }), true);
  assert.equal(blocked({ LIVE: { summary: {} } }), true);
  assert.equal(blocked({ STUDIO: {} }), true);
  assert.equal(blocked({ els: { clubEd: {} } }), true);
  // Nor over a first-visit screen tour (2026-11-29): the tour hands Today back when it closes.
  assert.equal(blocked({ TOUR: { id: "today" } }), true);
});

/** openShareOffer against a fake sheet, with the studio and the router stubbed. */
function offer() {
  const els: Record<string, any> = {};
  const $ = (id: string) => els[id] || (els[id] = { id, innerHTML: "", onclick: null, classList: { add() {}, remove() {}, contains: () => false } });
  const w = world([RUN("a", "2026-11-24"), RUN("b", "2026-11-23")]);
  const did: string[] = [];
  const api = lift(["openShareOffer", "shareOfferHtml", "shareOfferMark", "loadShareOffer"], Object.assign({}, w.scope, {
    $, ensureSheet: () => {}, SHEET_CTX: null, esc: (x: string) => String(x),
    closeSheet: () => did.push("close"), render: () => did.push("render:" + w.state.screen + ":" + w.state.viewRunId),
    openShareStudio: (r: { id: string }) => did.push("studio:" + r.id),
  }));
  return { api, els, did, w };
}

test("BLOCKER: \"Share it\" opens the studio on that run, over its own page; \"Not now\" is remembered", () => {
  const o = offer();
  const runs = o.w.state.logged as Record<string, unknown>[];
  assert.equal(o.api.openShareOffer(runs[0], [runs[1]]), true);
  assert.match(o.els.sheetBody.innerHTML, /Share your run\?/);
  assert.match(o.els.sheetBody.innerHTML, /5\.20 km · 29:10 · 5:36 \/km/);
  // Shown is asked — for this run and the older one still waiting.
  assert.deepEqual(o.w.marks(), { a: "offered", b: "offered" });
  o.els.soShare.onclick();
  assert.deepEqual(o.did, ["close", "render:runview:a", "studio:a"]);
  const n = offer();
  n.api.openShareOffer((n.w.state.logged as Record<string, unknown>[])[0], []);
  n.els.soLater.onclick();
  assert.equal(n.w.marks().a, "declined");
  assert.deepEqual(n.did, ["close"]);
});

test("BLOCKER: the offer is reachable — every way Today appears, after the welcome, and on the way back in", () => {
  // Wherever the road checkpoint is asked for, the share offer is asked for too, so neither can be stranded.
  const road = (SRC.match(/maybeRoadPopup\(\);/g) || []).length;
  const share = (SRC.match(/maybeRoadPopup\(\); maybeShareOffer\(\);/g) || []).length;
  assert.ok(road >= 3 && share === road, "a Today entry point asks for the checkpoint and not the share offer");
  assert.match(decomment(body("maybeShareOffer")), /setTimeout\(\(\) => \{\s*if \(shareOfferBlocked\(\)\) return;/,
    "the delayed showing does not check again, so it can land on top of the checkpoint");
});

/* ---- 4. Keep sharing until he is done ----------------------------------------------------------- */

function studio() {
  const cls = new Set<string>(["on"]);
  const ov = { classList: { add: (c: string) => cls.add(c), remove: (c: string) => cls.delete(c), contains: (c: string) => cls.has(c) } };
  const calls: string[] = [];
  const STUDIO: Record<string, any> = { run: { id: "a" }, parked: false, sent: {}, sheet: null, vw: 0, vh: 0 };
  const api = lift(["studioPark"], {
    STUDIO, document: { getElementById: () => ov }, window: { innerWidth: 390, innerHeight: 844 },
    studioSheet: (id: string | null) => calls.push("sheet:" + id),
    overlayModal: (_o: unknown, on: boolean) => calls.push("modal:" + on),
    studioMount: () => calls.push("mount"),
  });
  return { api, STUDIO, cls, calls };
}

test("BLOCKER: the studio steps aside for the club editor and comes back as he left it", () => {
  const s = studio();
  s.api.studioPark(true);
  assert.equal(s.STUDIO.parked, true);
  assert.equal(s.cls.has("on"), false, "the studio is still drawn over the club editor");
  // ⚠️ The app behind is released: the club editor lives inside .app, and an inert .app ignores every tap.
  assert.deepEqual(s.calls, ["sheet:null", "modal:false"]);
  s.api.studioPark(false);
  assert.equal(s.STUDIO.parked, false);
  assert.equal(s.cls.has("on"), true);
  assert.deepEqual(s.calls.slice(2), ["modal:true", "mount"], "the studio is not refitted and made modal again");
});

test("BLOCKER: sharing to Inte-Club parks the studio instead of closing it, and both ways out bring it back", () => {
  const toClub = decomment(body("shareToClub"));
  assert.match(toClub, /studioPark\(true\);/);
  assert.doesNotMatch(toClub, /closeShareStudio\(\)/, "the studio is closed, so his card is thrown away");
  assert.match(toClub, /fromStudio: true/);
  assert.match(decomment(body("openClubEditor")), /fromStudio: !!o\.fromStudio/);
  // Back out (×) or post: both go through clubEdClose, which brings the studio back.
  const close = decomment(body("clubEdClose"));
  assert.ok(close.indexOf("const backToStudio = !!(CLUBED && CLUBED.fromStudio)") < close.indexOf("CLUBED = null"),
    "the flag is read after the editor's state is gone");
  assert.match(close, /if \(backToStudio\) studioPark\(false\);/);
  // Posting from the studio stays in the studio, with the destinations up — not the club's grid, not the plan.
  const post = decomment(body("clubEdPost"));
  const stay = post.indexOf("if (S.fromStudio && STUDIO && !STUDIO.parked)");
  assert.ok(stay > 0 && stay < post.indexOf('state.tab = "community"'), "posting from the studio still leaves for the grid");
  assert.match(post.slice(stay), /studioMarkSent\("inteclub"\);\s*studioSheet\("dest"\);[\s\S]*?return;/);
  // And nothing refits a hidden studio while the club editor's keyboard resizes the window.
  assert.match(SRC, /if \(!STUDIO \|\| STUDIO\.parked\) return;\s*const w = window\.innerWidth/);
});

test("each destination he has used is ticked, the tile stays live, and the run counts as shared", () => {
  const tile = (sent: boolean) => (lift(["studioDestTile"], {
    STUDIO: { sent: sent ? { instagram: true } : {} }, esc: (x: string) => x, shareAppVia: () => " \u2014 opens the app",
  }).studioDestTile as (d: unknown) => string)({ id: "instagram", label: "Instagram", glyph: "" });
  assert.doesNotMatch(tile(false), /Shared|sent/);
  assert.match(tile(true), /class="sst-dest sent"/);
  assert.match(tile(true), /aria-label="Instagram — opens the app, shared"/);
  assert.match(tile(true), />✓ Shared</);
  assert.doesNotMatch(tile(true), /disabled/, "a used tile cannot be used again");
  // A tap that hands the card to an app counts; the club counts once it is posted (clubEdPost).
  const go = decomment(body("studioDest"));
  assert.ok(go.indexOf("studioMarkSent(id)") > go.indexOf('id === "inteclub"'), "the club is ticked before anything was posted");
  assert.match(decomment(body("studioMarkSent")), /shareOfferMark\(STUDIO\.run, "shared"\)/,
    "a run shared from the studio is offered again at the next open");
  // The badge's colours are declared tokens: an undeclared var() voids the whole rule silently.
  const css = /\.sst-sent \{[^}]*\}/.exec(html);
  assert.ok(css, "the Shared badge has no style");
  for (const v of css![0].match(/var\(--[a-z0-9-]+\)/g) || []) {
    const name = v.slice(4, -1);
    assert.ok(new RegExp(name + "\\s*:").test(html), name + " is not declared");
  }
});
