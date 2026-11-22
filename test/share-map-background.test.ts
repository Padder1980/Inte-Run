import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

/**
 * THE MAP BEHIND A SHARE CARD, AND THE BUTTONS THAT LED NOWHERE (owner, 2026-11-22).
 *
 *  - "When sharing a card at the end of a run. It doesn't allow an option to have the map in the background."
 *    The Photo tool now offers "Use the map": the route, as this card presents it, on the dark share basemap,
 *    made the card's picture (studioTakeMap), so every template and both shapes take it as they take a photo.
 *  - "In the debrief card, it doesnt allow me to add my trainers when i click the add trainers button." The run
 *    page's Shoes row set state.tab = "profile", a tab that does not exist. Two Inte-Club buttons did the same.
 *
 * Each claim here is driven through the real function lifted from the built page where it can be, and the
 * structural ones say why a source check is the honest measure.
 */

const page = () => readFileSync(new URL("../web/app.html", import.meta.url), "utf8");
function script(): string {
  const html = page();
  const at = html.indexOf("function studioTakeMap(");
  assert.ok(at > 0, "studioTakeMap is not in the build — run node web/app.ts");
  return html.slice(html.lastIndexOf("<script>", at) + 8, html.indexOf("</script>", at));
}
const SRC = script();
function body(name: string): string {
  const at = SRC.indexOf("function " + name + "(");
  assert.ok(at >= 0, "no function " + name + " in the build");
  let d = 0;
  for (let i = SRC.indexOf("{", at); i < SRC.length; i++) {
    if (SRC[i] === "{") d++;
    else if (SRC[i] === "}" && --d === 0) return SRC.slice(at, i + 1);
  }
  throw new Error("unbalanced braces in " + name);
}
function lift(names: string[], scope: Record<string, unknown> = {}): Record<string, any> {
  const keys = Object.keys(scope);
  const make = new Function(...keys, names.map(body).join("\n") + "\nreturn {" + names.join(",") + "};");
  return make(...keys.map((k) => scope[k]));
}
const decomment = (s: string) => s.replace(/^\s*\/\*[\s\S]*?\*\//gm, " ").replace(/(^|[^:'"\\])\/\/[^\n]*/g, "$1 ");

// A seafront run: south to north, about 4 km, enough points for the ends to be trimmed.
const ROUTE = Array.from({ length: 60 }, (_, i) => ({ lat: 54.664 + i * 0.0007, lng: -1.183 - i * 0.0004 }));

function mapApi(priv: { ends?: boolean; map?: boolean; loc?: boolean; date?: boolean } = {}) {
  const sp = { ends: false, map: false, loc: false, date: false, ...priv };
  return lift(["shareMapUnavailable", "shareMapSig", "runRoutePresentation", "redactRouteEnds"], {
    sharePrivacyFor: () => sp, PRIVACY: { ends: false, map: false }, PRIV_RADIUS_M: 250,
    rdMetresBetween: (a: any, b: any) => {
      const R = 6371000, r = (d: number) => d * Math.PI / 180;
      const h = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lng - a.lng) / 2) ** 2;
      return 2 * R * Math.asin(Math.sqrt(h));
    },
  });
}

test("a map is offered only for a route this card may show, and says why not in words", () => {
  const run = { id: "r", route: ROUTE };
  assert.equal(mapApi().shareMapUnavailable(run), "", "a visible route was refused a map");
  assert.match(mapApi().shareMapUnavailable({ id: "r", route: [] }), /No route was recorded/);
  assert.match(mapApi({ map: true }).shareMapUnavailable(run), /route is hidden/,
    "a map was offered over a route the runner has hidden");
  // ⚠️ A MAP SHOWS WHERE. With the place hidden on this card, a street map would put it back.
  assert.match(mapApi({ loc: true }).shareMapUnavailable(run), /place is hidden/,
    "a map was offered on a card whose place is hidden");
});

test("BLOCKER: the map's signature moves with the privacy switches, so a map made under others is never drawn", () => {
  const run = { id: "r", route: ROUTE };
  const full = mapApi({ ends: false }).shareMapSig(run);
  const trimmed = mapApi({ ends: true }).shareMapSig(run);
  assert.ok(full && trimmed, "a showable route has no signature");
  assert.notEqual(full, trimmed, "hiding the start and finish leaves the map's signature unchanged");
  assert.equal(mapApi({ loc: true }).shareMapSig(run), null, "a card with its place hidden still has a map signature");
  // And studioSync drops a stale map BEFORE the model is built from it, on every path into the card.
  const sync = decomment(body("studioSync"));
  const drop = sync.indexOf("SPHOTO.mapSig !== shareMapSig(");
  const model = sync.indexOf("shareCardModel(");
  assert.ok(drop > 0 && model > drop, "studioSync builds the card before it drops a map made under other switches");
  assert.match(sync.slice(drop, model), /SPHOTO = null/, "a stale map is not dropped");
});

test("the map is drawn where both shapes show it, above the numbers", () => {
  const api = lift(["shareMapFraming", "mercX", "mercY"], { MAP_TILE: 256, SHARE_MAP_W: 540, SHARE_MAP_H: 960 });
  // A long thin route north-south, and a short wide one east-west: both must land in the band.
  const wide = Array.from({ length: 20 }, (_, i) => ({ lat: 54.68, lng: -1.25 + i * 0.004 }));
  for (const r of [ROUTE, wide]) {
    const f = api.shareMapFraming(r);
    const pts = r.map((p: any) => [api.mercX(p.lng, f.z) - f.originX, api.mercY(p.lat, f.z) - f.originY]);
    const xs: number[] = pts.map((p: number[]) => p[0]!), ys: number[] = pts.map((p: number[]) => p[1]!);
    // CSS pixels of a 540 x 960 map (the picture is twice that): x inside the card's margins, y in 150..470,
    // which is inside a feed post's crop (142.5..817.5) and above both shapes' block of numbers.
    assert.ok(Math.min(...xs) >= 31 && Math.max(...xs) <= 509, "the route runs into the side margins");
    assert.ok(Math.min(...ys) >= 149 && Math.max(...ys) <= 471, "the route leaves the band above the numbers: " +
      Math.round(Math.min(...ys)) + "-" + Math.round(Math.max(...ys)));
  }
});

test("BLOCKER: the map is the card's picture through the one map path, with its credit, and no second route", () => {
  const take = decomment(body("studioTakeMap"));
  // ⚠️ THROUGH routeMapFor: the cache, the one-way fall back and the provider for the credit all live there.
  assert.match(take, /routeMapFor\(route, W, H, MAP_STYLE_SHARE, false, shareMapFraming\(route\)\)/,
    "the map does not go through routeMapFor with the share style and its own framing");
  assert.ok(!/loadRouteMap\(/.test(take), "the map fetches tiles itself, around the cache");
  // ⚠️ FROM THE ROUTE AS THIS CARD PRESENTS IT, never run.route.
  assert.match(take, /runRoutePresentation\(run, sharePrivacyFor\(run\)\)\.route/, "the map is drawn from the raw route");
  assert.ok(!/run\.route/.test(take), "the map reads run.route, past the card's privacy");
  assert.match(take, /SPHOTO = \{[\s\S]{0,200}?map: true, mapSig: sig,\s*attr: mapAttributionFor\(md\.prov\)/,
    "the map is not stored as the card's picture with its signature and the credit of the provider that drew it");
  // ⚠️ A TAINTED MAP IS REFUSED HERE, where it can be said, not at Share, where it cannot.
  assert.match(take, /getImageData\(0, 0, 1, 1\)/, "a map that would taint the card is not refused");
  // The templates' own route is not drawn over a map that already carries it.
  assert.match(decomment(body("shareCardModel")), /!\(opt\.photo && opt\.photo\.map\)/,
    "the templates draw a second route over the map");
  assert.match(decomment(body("sharePhotoView")), /map: !!photo\.map, attr: photo\.attr/,
    "the card is not told its picture is a map, so it cannot credit it");
  assert.match(decomment(body("shareDrawBody")), /m\.photo\.map && m\.photo\.attr\) shareMapCredit\(/,
    "a map background goes out without its provider's credit");
  // Reachable: the Photo tool renders the button, and the editor's click handler starts it.
  assert.match(body("studioMapBtnHtml"), /data-sst="map"/, "nothing renders the map button");
  assert.match(decomment(body("studioClick")), /what === "map"[^\n]*studioTakeMap\(\)/, "the map button is wired to nothing");
});

test("BLOCKER: no button sends the runner to a tab that does not exist", () => {
  // ⚠️ DERIVED FROM THE NAV ITSELF, so a sixth tab cannot make this lie. The run page's Shoes row and two Inte-Club
  // buttons set state.tab = "profile": no such tab, and the render that followed left a dead screen.
  const nav = /\$\("nav"\)\.innerHTML = (\[[^\]]+\])\.map/.exec(SRC);
  assert.ok(nav, "the bottom nav's tab list has moved; this guard no longer knows the tabs");
  const tabs: string[] = JSON.parse(nav[1]!);
  const code = decomment(SRC);
  const set = [...code.matchAll(/state\.tab = "([a-z]+)"/g)].map((m) => m[1]!);
  assert.ok(set.length > 10, "the sweep found almost no tab changes, so it is measuring nothing");
  const bad = [...new Set(set.filter((t) => !tabs.includes(t)))];
  assert.deepEqual(bad, [], "a button sends the runner to a tab that does not exist: " + bad.join(", "));
});

test("the run page's Shoes row opens a sheet over the run, and adding a pair there puts this run in them", () => {
  const wire = decomment(body("wireRunDebrief"));
  assert.match(wire, /what === "shoe"\) openRunShoeSheet\(viewedRun\(\)\)/, "the Shoes row does not open the shoe sheet");
  const sheet = decomment(body("openRunShoeSheet"));
  assert.match(sheet, /openShoeSheet\(null, pick\)/, "adding a pair from the run does not hand the new pair back to it");
  assert.match(sheet, /shoeAssignRun\(run, id \|\| null\)/, "picking a pair does not move the run's mileage");
  // ⚠️ AND IT KEEPS THE RUNNER WHERE THEY WERE: the row is repainted, not the page (render() scrolls to the top).
  assert.match(sheet, /\.rd-meta-v'\)/, "the row is not repainted in place");
  // The add sheet calls back with the pair's id instead of re-rendering when it is asked to.
  let shoes: any[] = [];
  const els: Record<string, any> = {};
  const api = lift(["openShoeSheet"], {
    loadShoes: () => shoes.slice(), saveShoes: (l: any[]) => { shoes = l; }, todayIso: () => "2026-11-22",
    esc: (x: string) => x, ensureSheet: () => {}, closeSheet: () => {}, SHOE_DEFAULT_RETIRE_KM: 650,
    render: () => { throw new Error("render() threw the runner back to the top of the run"); },
    $: (id: string) => els[id] || (els[id] = { value: id === "shName" ? "Novablast 5" : id === "shBase" ? "0" : "650",
      classList: { add() {} }, set innerHTML(_v: string) {} }),
  });
  let got: string | null = null;
  api.openShoeSheet(null, (id: string) => { got = id; });
  els.shSave.onclick();
  assert.equal(shoes.length, 1, "the pair was not added");
  assert.equal(got, shoes[0].id, "the caller was not handed the new pair's id");
  assert.equal(shoes[0].active, true, "the first pair added is not the pair being worn");
});
