import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as RC from "../web/entry.ts";
import {
  CODE128_PATTERNS, CODE128_QUIET, CODE128_START_B, CODE128_START_C, CODE128_STOP, code128Bars, code128Decode, code128Values,
  parkrunIdFrom,
} from "../src/barcode/code128.ts";

/**
 * R5 — YOUR PARKRUN BARCODE (PLAN.md Track R, built 2026-12-04).
 *
 * The engine half: the Code 128 table against the standard's own properties and published patterns, every barcode read
 * back to its text by walking the drawn bars against the table, and the parkrun ID from what was typed.
 * (Independently of these tests, `swift tools/scan-barcode.swift` hands drawn barcodes to Apple's Vision framework —
 * the reader iPhones use — and it read every one as Code 128 with the right text: notes/plan-setup-wizard.md, R5.)
 *
 * The app half, lifted out of the BUILT page: its own store (interun_ prefix, so backup, restore and Delete everything
 * find it), never a profile field; the page (the box, the white card, Change, Remove with Undo); Today's "Show my
 * barcode" on a Saturday with a parkrun in the plan, and only then; every control reachable and wired.
 */

// ── the engine ──────────────────────────────────────────────────────────────────────────────────────────────

test("the Code 128 table: 107 symbols, 11 modules each (stop 13), even bar modules, no two alike, the published start and stop", () => {
  assert.equal(CODE128_PATTERNS.length, 107);
  assert.equal(new Set(CODE128_PATTERNS).size, 107, "two symbols share a pattern");
  CODE128_PATTERNS.forEach((p, v) => {
    assert.match(p, /^[1-4]+$/, "symbol " + v + " has a width outside 1–4");
    const ws = [...p].map(Number);
    assert.equal(ws.length, v === 106 ? 7 : 6, "symbol " + v + " has the wrong number of elements");
    assert.equal(ws.reduce((a, b) => a + b, 0), v === 106 ? 13 : 11, "symbol " + v + " is not 11 modules wide");
    const bars = ws.filter((_, k) => k % 2 === 0).reduce((a, b) => a + b, 0);
    assert.equal(bars % 2, 0, "symbol " + v + " breaks the even-parity rule for bars");
  });
  // Published in the standard's table (ISO/IEC 15417, Table 1): value 0 (space in Code B), Start A/B/C and Stop.
  assert.equal(CODE128_PATTERNS[0], "212222");
  assert.equal(CODE128_PATTERNS[103], "211412");
  assert.equal(CODE128_PATTERNS[CODE128_START_B], "211214");
  assert.equal(CODE128_PATTERNS[CODE128_START_C], "211232");
  assert.equal(CODE128_PATTERNS[CODE128_STOP], "2331112");
});

/** Reads a drawn barcode back: bar and gap widths from the bars' positions, matched against the table. */
function readBars(b: { bars: Array<{ x: number; w: number }>; width: number }): string | null {
  const widths: number[] = [];
  b.bars.forEach((r, i) => {
    widths.push(r.w);
    const next = b.bars[i + 1];
    if (next) widths.push(next.x - (r.x + r.w));
  });
  const vals: number[] = [];
  let i = 0;
  while (i < widths.length) {
    const left = widths.length - i;
    const take = left === 7 ? 7 : 6;
    const v = CODE128_PATTERNS.indexOf(widths.slice(i, i + take).join(""));
    if (v < 0) return null;
    vals.push(v);
    i += take;
  }
  if (vals.pop() !== CODE128_STOP) return null;
  return code128Decode(vals);
}

test("every barcode reads back to its own text, with a quiet zone of at least 10 modules each side", () => {
  const ids = ["A1", "A12", "A123", "A1234", "A12345", "A123456", "A1234567", "A12345678", "A9876543210", "A0000001"];
  const others = ["Hello 128", "1234", "12", "123", "12345", "AB12CD3456EF", "~ !"];
  for (const t of [...ids, ...others]) {
    const b = code128Bars(t)!;
    assert.ok(b, t);
    assert.equal(readBars(b), t, t + " does not read back");
    assert.equal(b.bars[0]!.x, CODE128_QUIET);
    const last = b.bars[b.bars.length - 1]!;
    assert.equal(b.width - (last.x + last.w), CODE128_QUIET);
    assert.ok(CODE128_QUIET >= 10);
  }
  // A stray symbol is caught by the check symbol.
  const v = code128Values("A1234567")!;
  const bad = v.slice(); bad[2] = bad[2]! + 1;
  assert.equal(code128Decode(bad), null);
});

test("the digits are packed two to a symbol, so a parkrun barcode is shorter (wider bars on the same screen)", () => {
  const v = code128Values("A1234567")!;
  // Start B, A, 1 (to pair the rest), Code C, 23 45 67, check.
  assert.deepEqual(v.slice(0, -1), [CODE128_START_B, 33, 17, 99, 23, 45, 67]);
  // Against the same text all in Code B: 10 symbols, here 8.
  assert.ok(v.length < 2 + "A1234567".length);
  assert.equal(code128Values("A123456")![2], 99, "an even run goes straight into Code C");
  assert.equal(code128Values("1234")![0], CODE128_START_C);
  assert.equal(code128Values("1234AB")![0], CODE128_START_C, "four digits first: start in Code C");
  assert.equal(code128Values("123AB")![0], CODE128_START_B, "three digits first: Code B");
});

test("only text Code 128 can carry", () => {
  assert.equal(code128Values(""), null);
  assert.equal(code128Values("é1"), null);
  assert.equal(code128Values("A\n1"), null);
  assert.equal(code128Bars(""), null);
});

test("a parkrun ID from what was typed: the letter A and then numbers", () => {
  assert.equal(parkrunIdFrom("A1234567"), "A1234567");
  assert.equal(parkrunIdFrom(" a 123 4567 "), "A1234567");
  assert.equal(parkrunIdFrom("1234567"), "A1234567", "only the digits typed: the A is added");
  assert.equal(parkrunIdFrom("A-123-456"), "A123456");
  for (const bad of ["", "A", "B123", "A12x", "AA123", "A12345678901", "hartlepool"]) assert.equal(parkrunIdFrom(bad), "", bad);
  assert.equal(RC.parkrunIdFrom("a1"), "A1", "the page reaches it through RC");
  assert.equal(typeof RC.code128Bars, "function");
});

// ── the app ─────────────────────────────────────────────────────────────────────────────────────────────────

const PAGE = readFileSync(new URL("../web/app.html", import.meta.url), "utf8");
const SRC = (() => {
  const at = PAGE.indexOf("function parkrunBodyHtml(");
  assert.ok(at > 0, "parkrunBodyHtml is not in the build — run node web/app.ts");
  return PAGE.slice(PAGE.lastIndexOf("<script>", at) + 8, PAGE.indexOf("</script>", at));
})();
const CSS = (() => { const m = PAGE.match(/<style>([\s\S]*?)<\/style>/); return m ? m[1]! : ""; })();
function fn(name: string): string {
  const at = SRC.indexOf("\nfunction " + name + "(");
  assert.ok(at >= 0, "no function " + name + " in the build");
  let d = 0;
  for (let i = SRC.indexOf("{", at); i < SRC.length; i++) {
    if (SRC[i] === "{") d++;
    else if (SRC[i] === "}" && --d === 0) return SRC.slice(at + 1, i + 1);
  }
  throw new Error("unbalanced " + name);
}
function konst(name: string): string {
  const m = SRC.match(new RegExp("\\n((?:const|let) " + name + " = [^\\n]*;)"));
  assert.ok(m, "no const " + name + " in the build");
  return m![1]!;
}
const nocomment = (s: string) => s.replace(/^\s*\/\*[\s\S]*?\*\//gm, " ").replace(/^\s*\/\/[^\n]*$/gm, " ").replace(/(^|[^:'"\\])\/\/[^\n]*/g, "$1 ");

function fakeStorage(init: Record<string, string> = {}) {
  const m = new Map(Object.entries(init));
  return {
    getItem: (k: string) => (m.has(k) ? m.get(k)! : null), setItem: (k: string, v: string) => { m.set(k, String(v)); },
    removeItem: (k: string) => { m.delete(k); }, key: (i: number) => [...m.keys()][i] ?? null, get length() { return m.size; }, m,
  };
}
const ESC = (s: unknown) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** The barcode functions in a sandbox over a fake localStorage and fake elements. */
function box(opts: { today?: string; store?: Record<string, string>; profile?: any; placed?: boolean } = {}) {
  const ls = fakeStorage(opts.store || {});
  const els: Record<string, any> = {};
  const toasts: string[] = [];
  let undo: null | (() => void) = null;
  const env: Record<string, unknown> = {
    RC, ICON: { barcode: "<svg></svg>" }, esc: ESC, localStorage: ls, todayIso: () => opts.today || "2026-12-12",
    $: (id: string) => els[id] || null, toast: (m: string) => toasts.push(m), toastUndo: (m: string, u: () => void) => { toasts.push(m); undo = u; },
    bRacePlaced: () => opts.placed !== false, ensureSheet: () => {}, SHEET_CTX: null,
  };
  const fns = ["raceEventOf", "loadParkrunId", "saveParkrunId", "parkrunBarcodeSvg", "parkrunCardHtml", "parkrunFormHtml", "parkrunBodyHtml",
    "parkrunBarcodeView", "wireParkrunBarcode", "parkrunToday", "parkrunTodayHtml"];
  const body = "let profile = __p;\n" + konst("PARKRUN_KEY") + "\n" + konst("PARKRUN_EDITING") + "\n" + fns.map(fn).join("\n") +
    "\nreturn { " + fns.join(", ") + ", PARKRUN_KEY, get editing() { return PARKRUN_EDITING; } };";
  const names = Object.keys(env);
  const api = new Function("__p", ...names, body)(opts.profile || { name: "Adam" }, ...names.map((n) => env[n]));
  return Object.assign(api, { els, ls, toasts, undo: () => undo && undo() });
}

test("its own store, interun_parkrun_v1 — found by backup, restore and Delete everything; never a profile field", () => {
  const b = box();
  assert.equal(b.PARKRUN_KEY, "interun_parkrun_v1");
  const prefixes = new Function(konst("BACKUP_PREFIXES") + "\nreturn BACKUP_PREFIXES;")() as string[];
  assert.ok(prefixes.some((p) => b.PARKRUN_KEY.indexOf(p) === 0), "the backup and Delete everything would not find the barcode");
  const never = new Function(konst("BACKUP_NEVER") + "\nreturn BACKUP_NEVER;")() as string[];
  assert.ok(!never.includes(b.PARKRUN_KEY), "the backup leaves the barcode out");
  // Not a profile field: profile saves rebuild the profile, and the ID would be lost.
  assert.doesNotMatch(nocomment(SRC), /profile\.parkrun/, "the ID is kept on the profile");
  // Saved, read, rubbish ignored, removed.
  b.saveParkrunId("A1234567");
  assert.equal(JSON.parse(b.ls.getItem("interun_parkrun_v1")).id, "A1234567");
  assert.equal(b.loadParkrunId(), "A1234567");
  b.ls.setItem("interun_parkrun_v1", "{bad json"); assert.equal(b.loadParkrunId(), "");
  b.ls.setItem("interun_parkrun_v1", JSON.stringify({ id: "B12" })); assert.equal(b.loadParkrunId(), "");
  b.saveParkrunId(""); assert.equal(b.ls.getItem("interun_parkrun_v1"), null);
});

test("the page: the box to add your ID, then the barcode on a white card with the ID in large text", () => {
  const b = box();
  const empty = b.parkrunBodyHtml();
  assert.match(empty, /id="pbId"/); assert.match(empty, /id="pbSave"/);
  assert.match(empty, /<label class="pk-l" for="pbId">Your parkrun ID<\/label>/);
  assert.doesNotMatch(empty, /id="pbCard"|id="pbCancel"/, "a barcode or a way back to one with nothing saved");
  assert.match(empty, /Inte-Run is not affiliated with parkrun\./);
  assert.match(empty, /Your barcode stays on this phone: it is never sent anywhere\./);

  b.saveParkrunId("A1234567");
  const full = b.parkrunBodyHtml();
  const rects = [...full.matchAll(/<rect x="(\d+)" y="0" width="(\d+)"/g)].map((m) => ({ x: +m[1]!, w: +m[2]! }));
  const want = RC.code128Bars("A1234567")!;
  assert.deepEqual(rects, want.bars, "the bars on screen are not the barcode of the ID");
  assert.match(full, new RegExp('viewBox="0 0 ' + want.width + ' '));
  assert.match(full, /<div class="pk-id num">A1234567<\/div>/);
  assert.match(full, /<div class="pk-who">Adam<\/div>/);
  assert.match(full, /id="pbChange"/); assert.match(full, /id="pbRemove"/);
  assert.match(b.parkrunBarcodeView(), /^<h2 class="sec pk-h">Your parkrun barcode<\/h2>/);
  // White card, black bars, in BOTH themes: set once, never redefined in a theme block.
  assert.match(CSS, /\.pk-card \{[^}]*background: #fff;/);
  assert.match(CSS, /\.pk-svg \{[^}]*fill: #000;/);
  assert.match(CSS, /\.pk-id \{[^}]*color: #111;/);
  assert.equal((CSS.match(/\.pk-card[\s,{]/g) || []).length, 1, "the card is restyled somewhere (a theme block?)");
  // iOS zooms into a box under 16px.
  assert.match(CSS, /\.pk-in \{[^}]*font-size: var\(--t-card\);/, "the ID box is not on the 17px step");
  assert.match(CSS, /--t-card: calc\(17px \* var\(--tscale\)\)/);
});

test("Save, Change, Keep, Remove and Undo do what they say", () => {
  const b = box();
  let draws = 0;
  const redraw = () => { draws++; };
  const mk = (value = "") => { b.els.pbId = { value, focus() {} }; b.els.pbErr = { textContent: "" }; b.els.pbSave = {}; };
  mk("hello");
  b.wireParkrunBarcode(redraw);
  b.els.pbSave.onclick();
  assert.match(b.els.pbErr.textContent, /doesn.u2019t look like a parkrun ID|doesn’t look like a parkrun ID/);
  assert.equal(b.loadParkrunId(), "", "rubbish was saved"); assert.equal(draws, 0);
  b.els.pbId.value = " a 123 4567 ";
  b.els.pbId.onkeydown({ key: "Enter", preventDefault() {} });
  assert.equal(b.loadParkrunId(), "A1234567"); assert.equal(draws, 1); assert.deepEqual(b.toasts, ["Barcode saved"]);

  b.els.pbChange = {}; b.els.pbRemove = {}; b.els.pbCancel = {};
  b.wireParkrunBarcode(redraw);
  b.els.pbChange.onclick(); assert.equal(b.editing, true);
  assert.match(b.parkrunBodyHtml(), /id="pbId"[^>]*value="A1234567"/, "Change opens the box without the ID in it");
  assert.match(b.parkrunBodyHtml(), /id="pbCancel">Keep my barcode/);
  b.els.pbCancel.onclick(); assert.equal(b.editing, false);
  b.els.pbRemove.onclick();
  assert.equal(b.loadParkrunId(), ""); assert.equal(b.toasts.at(-1), "Barcode removed");
  b.undo(); assert.equal(b.loadParkrunId(), "A1234567", "Undo does not bring it back");
});

test("Today offers it on a Saturday with a parkrun in the plan, and only then", () => {
  const SAT = "2026-12-12", FRI = "2026-12-11";
  const pr = { kind: "parkrun", name: "Hartlepool parkrun", dist: "5k", date: SAT };
  // The main race.
  let b = box({ today: SAT, profile: { raceEvent: pr, raceDate: SAT, goalDist: "5k" } });
  assert.equal(b.parkrunToday()?.name, "Hartlepool parkrun");
  let h = b.parkrunTodayHtml();
  assert.match(h, /id="pbToday"/); assert.match(h, /Hartlepool parkrun today/); assert.match(h, /Add your barcode, ready to scan/);
  b.saveParkrunId("A1"); assert.match(b.parkrunTodayHtml(), /Show my barcode/);
  // Not the day; the race moved off it; not a parkrun.
  assert.equal(box({ today: FRI, profile: { raceEvent: { ...pr, date: FRI }, raceDate: FRI } }).parkrunTodayHtml(), "", "a Friday");
  assert.equal(box({ today: SAT, profile: { raceEvent: pr, raceDate: "2026-12-19" } }).parkrunToday(), null);
  assert.equal(box({ today: SAT, profile: { raceEvent: { name: "Great North 5K", dist: "5k", date: SAT }, raceDate: SAT } }).parkrunToday(), null);
  assert.equal(box({ today: "2026-12-19", profile: { raceEvent: pr, raceDate: SAT } }).parkrunToday(), null, "the Saturday after");
  // The extra race inside a longer plan (raced, or easy in Rebuild): only while the engine has it placed.
  const half = { raceEvent: null, raceDate: "2027-04-04", goalDist: "half", bRace: { distance: "5k", dateIso: SAT, event: pr } };
  assert.equal(box({ today: SAT, profile: half }).parkrunToday()?.name, "Hartlepool parkrun");
  assert.equal(box({ today: SAT, profile: half, placed: false }).parkrunToday(), null, "a parkrun the plan left out");
  assert.equal(box({ today: SAT, profile: { ...half, bRace: { ...half.bRace, dateIso: "2026-12-19" } } }).parkrunToday(), null);
  assert.equal(box({ today: SAT, profile: { goalDist: "half" } }).parkrunToday(), null, "no parkrun at all");
});

test("every way in is reachable and every control is wired", () => {
  const prof = nocomment(fn("viewProfile"));
  assert.match(prof, /label: "parkrun barcode", value: loadParkrunId\(\) \|\| "Not added", action: "parkrun"/, "no Profile row");
  assert.match(fn("supportDetail"), /if \(id === "parkrun"\) return back \+ parkrunBarcodeView\(\);/, "the row opens nothing");
  assert.match(nocomment(fn("viewToday")), /parkrunTodayHtml\(\)/, "Today never asks");
  const w = nocomment(fn("wire"));
  assert.match(w, /state\.support === "parkrun"[^\n]*wireParkrunBarcode\(render\)/, "the page's buttons are not wired");
  assert.match(w, /\$\("pbToday"\); if \(pbt\) pbt\.onclick = openParkrunSheet;/, "Show my barcode does nothing");
  assert.match(nocomment(fn("openParkrunSheet")), /wireParkrunBarcode\(fill\)/, "the sheet's buttons are not wired");
  // Every id the body draws has a handler, and every handler's id is drawn.
  const drawn = new Set([...(fn("parkrunCardHtml") + fn("parkrunFormHtml") + fn("parkrunBodyHtml")).matchAll(/id="(pb\w+)"/g)].map((m) => m[1]!));
  const wired = new Set([...nocomment(fn("wireParkrunBarcode")).matchAll(/\$\("(pb\w+)"\)/g)].map((m) => m[1]!));
  for (const id of ["pbSave", "pbId", "pbCancel", "pbChange", "pbRemove"]) { assert.ok(drawn.has(id), id + " not drawn"); assert.ok(wired.has(id), id + " not wired"); }
  for (const id of wired) assert.ok(drawn.has(id), id + " is wired but never drawn");
  assert.ok(/barcode: '<svg/.test(SRC), "the icon is missing");
});
