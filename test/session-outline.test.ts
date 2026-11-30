/**
 * THE SESSION SHEET'S OUTLINE (owner, 2026-11-30): "catch the runner's eye when the sheet opens" — a line in the
 * app's blue and red round the session's step cards and its "Why this session?" row, with a blue and a red light
 * that run round it a few times when the sheet opens and then settle.
 *
 * What this file holds the build to:
 *  1. The outline wraps EXACTLY the step cards and the Why row: the real sessionStages / sessionDetailHtml /
 *     whyThisSession, lifted out of the built page, run over real sessions from the real plan engine with real
 *     warm-ups from the engine's own buildWarmup. The quiet "no warm-up needed" sentence stays above it, a lone
 *     Why row gets no frame, and the sheet composes it in the place the cards always were.
 *  2. Only opening a sheet starts the lights; the in-place redraws do not replay them.
 *  3. Every colour the outline paints with is the app's blue (--steady) or red (--eff-hard), and each is declared
 *     in all FOUR theme blocks (an undeclared var() voids the whole declaration, silently).
 *  4. Reduced motion stops every animation the outline has, and none of them runs for ever. (Its moving light is drawn
 *     by script — mlineDraw, kind "detail" — and is held by test/moving-lines.test.ts: one light, a steady pace.)
 *  5. Nothing on the sheet moves: the wrapper adds no box of its own, and the line sits outside the cards.
 *
 * Run `node web/app.ts` first: this reads web/app.html.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { generatePlan } from "../src/plan/generate-plan.ts";
import { buildWarmup } from "../src/science/warmup.ts";
import type { Athlete, Goal } from "../src/domain/types.ts";

const PAGE = fileURLToPath(new URL("../web/app.html", import.meta.url));
const HTML = readFileSync(PAGE, "utf8");
const SRC = (() => {
  const marker = HTML.indexOf("function sessionDetailHtml(");
  assert.ok(marker >= 0, "sessionDetailHtml is not in the build — run node web/app.ts");
  return HTML.slice(HTML.lastIndexOf("<script>", marker) + 8, HTML.indexOf("</script>", marker));
})();
const CSS = (() => {
  const at = HTML.indexOf("<style");
  return HTML.slice(HTML.indexOf(">", at) + 1, HTML.indexOf("</style>", at)).replace(/\/\*[\s\S]*?\*\//g, " ");
})();
function fnBody(name: string): string {
  const at = SRC.indexOf("function " + name + "(");
  assert.ok(at >= 0, "no function " + name + " in the build");
  let d = 0;
  for (let i = SRC.indexOf("{", at); i < SRC.length; i++) {
    if (SRC[i] === "{") d++;
    else if (SRC[i] === "}") { d--; if (!d) return SRC.slice(at, i + 1); }
  }
  throw new Error("unbalanced braces in " + name);
}
function constStmt(name: string): string {
  const at = SRC.search(new RegExp("^(?:const|let) " + name + " = ", "m"));
  assert.ok(at >= 0, "no const " + name + " in the build");
  let d = 0;
  for (let i = at; i < SRC.length; i++) {
    const c = SRC[i]!;
    if (c === "[" || c === "{" || c === "(") d++;
    else if (c === "]" || c === "}" || c === ")") d--;
    else if (c === ";" && d === 0) return SRC.slice(at, i + 1);
  }
  throw new Error("unterminated const " + name);
}
const decomment = (s: string) =>
  s.replace(/^\s*\/\*[\s\S]*?\*\//gm, " ").replace(/(^|[^:'"\\])\/\/[^\n]*/g, "$1 ");

/* ------------------------------------------------------------------------------------------------ *
 * The lift: the real functions, their real dependencies derived (never listed), the warm-up at the  *
 * boundary supplied by the engine's own generator.                                                 *
 * ------------------------------------------------------------------------------------------------ */
const ROOTS = ["sessionStages", "sessionDetailHtml", "whyThisSession"];
/** warmupCardFor asks the engine with the runner's profile and the weather; the harness asks the same engine. */
const STUB = new Set(["warmupCardFor", "withGeneratedWarmup", "state", "profile", "RC", "PLAN", "RAW"]);
function lift() {
  const DECL = new Set<string>();
  for (const m of SRC.matchAll(/^function ([A-Za-z_$][\w$]*)\(/gm)) DECL.add(m[1]!);
  const CONSTS = new Set<string>();
  for (const m of SRC.matchAll(/^(?:const|let) ([A-Za-z_$][\w$]*)(?: = |, )/gm)) CONSTS.add(m[1]!);
  const fns = new Set<string>(), consts = new Set<string>(), q = [...ROOTS];
  while (q.length) {
    const n = q.pop()!;
    if (fns.has(n) || STUB.has(n)) continue;
    fns.add(n);
    for (const t of decomment(fnBody(n)).matchAll(/\b([A-Za-z_$][\w$]*)\b/g)) {
      if (DECL.has(t[1]!)) q.push(t[1]!);
      else if (CONSTS.has(t[1]!) && !STUB.has(t[1]!)) consts.add(t[1]!);
    }
  }
  const body = "let __wu = null;\n" +
    "const warmupCardFor = (s) => __wu(s), withGeneratedWarmup = (s) => s, state = { subj: null }, profile = {}, RC = {};\n" +
    [...consts].map(constStmt).join("\n") + "\n" + [...fns].map(fnBody).join("\n") + "\n" +
    "return { " + [...fns].join(", ") + ", __setWarmup: (f) => { __wu = f; }, __setSubj: (s) => { state.subj = s; } };";
  return { api: new Function(body)() as any, fns: [...fns] };
}
const { api, fns: LIFTED } = lift();

const iso = (d: Date) => d.toISOString().slice(0, 10);
const now = new Date();
const PLAN = generatePlan({
  experience: "recreational", daysPerWeek: 5, ageYears: 45, sex: "m", strengthTraining: false,
  recent: { distanceMeters: 5000, timeSeconds: 1500 },
} as unknown as Athlete, {
  distance: "half", targetTimeSeconds: 6300,
  raceDateIso: iso(new Date(now.getTime() + 91 * 864e5)), startDateIso: iso(now),
} as unknown as Goal, {});
const ALL: any[] = PLAN.weeks.flatMap((w: any) => w.sessions || []);
const first = (pred: (s: any) => boolean, what: string) => {
  const s = ALL.find(pred);
  assert.ok(s, "the plan fixture has no " + what);
  return s;
};
const engineWarmup = (s: any) => buildWarmup(s, "intermediate", {});

/** The text inside the first <div class="sd-detail">, matched to its own closing tag. */
function outlined(html: string): { before: string; inside: string; after: string } | null {
  const open = '<div class="sd-detail">';
  const at = html.indexOf(open);
  if (at < 0) return null;
  let d = 0;
  for (const m of html.slice(at).matchAll(/<div\b|<\/div>/g)) {
    d += m[0] === "</div>" ? -1 : 1;
    if (!d) {
      const end = at + m.index! + m[0].length;
      return { before: html.slice(0, at), inside: html.slice(at + open.length, end - 6), after: html.slice(end) };
    }
  }
  throw new Error("the outline's div is never closed");
}
/** What the sheet renders for a staged session, in the order sessionSheetHtml composes it. */
function sheetPart(sess: any) {
  const st = api.sessionStages(sess, "var(--eff-hard)");
  return st.lead + api.sessionDetailHtml(st.cards, api.whyThisSession(sess));
}
const count = (s: string, needle: string) => s.split(needle).length - 1;

test("the outline wraps every step card and the Why row — and the quiet no-warm-up line stays above it", () => {
  assert.ok(LIFTED.includes("structureRows") && LIFTED.includes("warmupHtml"),
    "the lift did not reach the real stage builders: " + LIFTED.join(", "));
  let checked = 0;

  // A session with a generated warm-up: three stage cards, all inside, with the Why row last.
  api.__setWarmup(engineWarmup);
  const hard = first((s) => s.type === "vo2" && !!s.description && !!engineWarmup(s)?.phases?.length, "interval session with a warm-up");
  const h = sheetPart(hard);
  const o = outlined(h);
  assert.ok(o, "an interval session's sheet has no outline");
  assert.equal(count(h, '<div class="sd-detail">'), 1, "more than one outline on one sheet");
  assert.equal(count(o!.inside, 'class="sd-stage"'), count(h, 'class="sd-stage"'), "a step card sits outside the outline");
  assert.ok(count(o!.inside, 'class="sd-stage"') >= 2, "the fixture reached fewer than two stage cards");
  assert.ok(o!.inside.includes('class="sd-why"'), "the Why row is outside the outline");
  assert.ok(!o!.before.includes("sd-why") && !o!.after.includes("sd-why"), "a second Why row escaped the outline");
  // The block is the cards and the Why row and nothing else: the light's SVGs are added by the script, not the markup.
  assert.match(o!.inside, /<\/details>$/, "something follows the Why row inside the outline");
  assert.ok(!/<svg|<span class="sd-/.test(o!.inside.replace(/<details class="sd-(stage|why)"[\s\S]*?<\/details>/g, "")), "the outline's markup carries more than the cards and the Why row");
  assert.ok(o!.inside.indexOf('class="sd-why"') > o!.inside.lastIndexOf('class="sd-stage"'), "the Why row is no longer below the steps");
  checked++;

  // An easy run: the engine says no warm-up is needed. That sentence is not a card, so it leads, above the frame.
  const easy = first((s) => s.type === "easy" && !!engineWarmup(s)?.notNeeded, "easy run the engine gives no warm-up");
  const e = sheetPart(easy);
  const oe = outlined(e);
  assert.ok(oe, "an easy run's sheet has no outline");
  assert.ok(oe!.before.includes('class="wu-none"'), "the no-warm-up sentence is not above the outline");
  assert.ok(!oe!.inside.includes("wu-none"), "the no-warm-up sentence is inside the frame, a few pixels from the line");
  assert.ok(oe!.inside.includes('class="sd-stage"'), "the easy run's main set is outside the outline");
  checked++;

  // Unwell: no warm-up at all, and the card that says so is a card — it belongs inside with the rest.
  // ⚠️ The runner must SAY so (2026-11-30): a null warm-up alone is a mobility session, not illness, and
  // shows nothing (test/warmup-unwell-card.test.ts).
  api.__setWarmup(() => null);
  api.__setSubj({ soreness: "none", energy: "good", stress: "low", illness: "unwell" });
  const u = outlined(sheetPart(hard));
  api.__setSubj(null);
  assert.ok(u && u.inside.includes('class="card wu-card"'), "the unwell card is not framed with the other cards");
  checked++;

  // No cards: a lone Why row is never framed.
  assert.equal(api.sessionDetailHtml("", '<details class="sd-why"></details>'), '<details class="sd-why"></details>',
    "a Why row with no cards above it is framed on its own");
  checked++;
  assert.equal(checked, 4);
});

test("the sheet composes it where the cards were, and only opening a sheet starts the lights", () => {
  const sheet = decomment(fnBody("sessionSheetHtml"));
  assert.match(sheet, /const st = sessionStages\(sess, sc\);\s*body = st\.lead;\s*cards = st\.cards;/,
    "the staged branch no longer hands its cards to the outline");
  assert.match(sheet, /heatBlockHtml\(sess\) \+\s*body \+\s*sessionDetailHtml\(cards, whyThisSession\(sess\)\) \+\s*fuelHtml\(sess\)/,
    "the outlined block is not where the steps and the Why row were");
  // The strength list is not cards: its branch must leave cards empty, so the outline never draws round it.
  assert.match(sheet, /let body, cards = "";\s*if \(sess\.exercises && sess\.exercises\.length\) \{\s*body = '<div class="ex-list">/,
    "the strength list could reach the outline");

  const open = decomment(fnBody("openSessionSheet"));
  assert.match(open, /innerHTML = sessionSheetHtml\(sess, SHEET_CTX\.week\);\s*const detail = document\.querySelector\("#sheetBody \.sd-detail"\);\s*if \(detail\) detail\.classList\.add\("play"\);/,
    "opening a sheet does not start the lights on the node it just wrote");
  // ...and nothing else does: a redraw that replays them pulls the eye off whatever the runner was reading.
  const starters = [...decomment(SRC).matchAll(/classList\.add\("play"\)/g)].length;
  assert.equal(starters, 1, "something other than openSessionSheet starts the outline's lights");
  assert.ok(!/classList\.add\("play"\)/.test(decomment(fnBody("reopenSessionSheet"))), "an in-place redraw replays the lights");
  // No listener: a class on a fresh node is the whole mechanism, so wire() cannot stack anything.
  assert.ok(!/sd-detail[^;\n]*addEventListener|addEventListener[^;\n]*sd-detail/.test(decomment(SRC)), "the outline has grown a listener");
});

/* ------------------------------------------------------------------------------------------------ *
 * The stylesheet                                                                                   *
 * ------------------------------------------------------------------------------------------------ */
type Rule = { sel: string; body: string; at: string[] };
/** Every rule with its enclosing at-rules, so a rule inside a media query is known to be there. */
function parse(css: string): Rule[] {
  const out: Rule[] = [], stack: string[] = [];
  let buf = "";
  for (let i = 0; i < css.length; i++) {
    const c = css[i]!;
    if (c === "{") {
      const pre = buf.trim(); buf = "";
      if (/^@(media|supports|keyframes|-webkit-keyframes)/.test(pre)) { stack.push(pre); continue; }
      const end = css.indexOf("}", i);
      out.push({ sel: pre, body: css.slice(i + 1, end), at: [...stack] });
      i = end;
    } else if (c === "}") { stack.pop(); buf = ""; }
    else if (c === ";" && !stack.length && buf.trim().startsWith("@")) buf = "";
    else buf += c;
  }
  return out;
}
const RULES = parse(CSS);
const OURS = RULES.filter((r) => /\.sd-detail|\.sd-lights/.test(r.sel) && !r.at.some((a) => a.startsWith("@keyframes")));
const decls = (r: Rule) => r.body.split(";").map((d) => d.trim()).filter(Boolean).map((d) => {
  const k = d.indexOf(":");
  return [d.slice(0, k).trim(), d.slice(k + 1).trim()] as [string, string];
});

test("its colours are the app's blue and red, each declared in all four theme blocks", () => {
  assert.ok(OURS.length >= 4, "only " + OURS.length + " outline rules found — the stylesheet parse is not reaching them");
  const colour = new Set<string>(), other = new Set<string>();
  for (const r of OURS) {
    for (const [prop, val] of decls(r)) {
      if (/mask/.test(prop)) continue; // a mask's #000 is an alpha stencil, not a colour anybody sees
      // A registered property (the light's angle, inside the gradient) is a number, not a colour.
      for (const m of val.matchAll(/var\((--[\w-]+)/g)) {
        const registered = RULES.some((x) => x.sel === "@property " + m[1]);
        (/background|color|shadow|fill|stroke/.test(prop) && !registered ? colour : other).add(m[1]!);
      }
      if (/background|color|shadow/.test(prop)) {
        assert.ok(!/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/i.test(val), "a literal colour in " + r.sel + " { " + prop + " } — use the theme tokens");
      }
    }
  }
  assert.deepEqual([...colour].sort(), ["--eff-hard", "--steady"], "the outline paints with something other than the app's blue and red");

  // The four places colour tokens are declared: base :root, the dark media query, and the two data-theme blocks.
  const blocks: Array<[string, (r: Rule) => boolean]> = [
    [":root", (r) => r.sel === ":root" && !r.at.length],
    ["prefers-color-scheme: dark", (r) => r.sel === ":root" && r.at.some((a) => /prefers-color-scheme:\s*dark/.test(a))],
    ['[data-theme="light"]', (r) => r.sel === ':root[data-theme="light"]'],
    ['[data-theme="dark"]', (r) => r.sel === ':root[data-theme="dark"]'],
  ];
  for (const [name, pick] of blocks) {
    const declared = new Set(RULES.filter(pick).flatMap((r) => decls(r).map(([k]) => k)));
    assert.ok(declared.size > 10, "the " + name + " token block was not found");
    for (const v of colour) assert.ok(declared.has(v), v + " is not declared in the " + name + " block — the outline is void there");
  }
  // The rest are the spacing and radius ladders (theme-independent, base :root) and the registered angle.
  const base = new Set(RULES.filter((r) => r.sel === ":root" && !r.at.length).flatMap((r) => decls(r).map(([k]) => k)));
  for (const v of other) {
    if (base.has(v)) continue;
    const reg = RULES.find((r) => r.sel === "@property " + v);
    assert.ok(reg, v + " is neither a declared token nor a registered property");
    assert.match(reg!.body, /syntax:\s*"<angle>"/, v + " is registered as something other than an angle");
    assert.match(reg!.body, /initial-value:\s*0deg/, v + " has no starting angle");
  }
});

test("reduced motion stops every animation of the outline, and none of them runs for ever", () => {
  const animated = OURS.filter((r) => !r.at.length && decls(r).some(([k]) => k === "animation"));
  assert.ok(animated.length >= 1, "the outline's still line no longer fades up (" + animated.length + ")");
  const still = OURS.filter((r) => r.at.some((a) => /prefers-reduced-motion:\s*reduce/.test(a)) && /animation:\s*none/.test(r.body))
    .flatMap((r) => r.sel.split(",").map((s) => s.trim()));
  for (const r of animated) {
    for (const sel of r.sel.split(",").map((s) => s.trim())) {
      assert.ok(still.includes(sel), sel + " still animates under prefers-reduced-motion");
    }
    const val = decls(r).find(([k]) => k === "animation")![1];
    assert.ok(!/infinite/.test(val), r.sel + " runs for ever: " + val);
    for (const name of val.split(",").map((a) => a.trim().split(/\s+/)[0]!)) {
      assert.ok(CSS.includes("@keyframes " + name + " {"), "no @keyframes " + name);
    }
  }
  // The still line is what reduced motion keeps: it must be visible on its own, not left at the faint level the
  // lights use while they run.
  const line = OURS.find((r) => r.sel === ".sd-detail::before" && !r.at.length)!;
  const op = Number((decls(line).find(([k]) => k === "opacity") || ["", "1"])[1]);
  assert.ok(op >= 0.4, "the resting line is too faint to be the whole effect: opacity " + op);
});
test("nothing on the sheet moves: the wrapper adds no box, and every layer sits outside the cards, untappable", () => {
  const wrap = OURS.filter((r) => r.sel === ".sd-detail" && !r.at.length);
  assert.equal(wrap.length, 1, "the wrapper's own rule is missing or split");
  for (const [k, v] of decls(wrap[0]!)) {
    assert.ok(["position", "isolation"].includes(k), ".sd-detail sets " + k + ": " + v + " — that changes the block's size or spacing");
  }
  const layers = OURS.filter((r) => !r.at.length && /inset/.test(r.body) && !/inset:\s*0/.test(r.body));
  assert.ok(layers.length >= 1, "the outline's layer rule was not found");
  for (const r of layers) {
    assert.match(r.body, /position:\s*absolute/, r.sel + " is in the flow");
    assert.match(r.body, /inset:\s*calc\(-1 \* var\(--s1\)\)/, r.sel + " is not drawn outside the cards");
    assert.match(r.body, /border-radius:\s*calc\(var\(--r-card\) \+ var\(--s1\)\)/, r.sel + "'s corners are not concentric with the cards'");
    assert.match(r.body, /pointer-events:\s*none/, r.sel + " can swallow a tap meant for a card");
    assert.ok(r.sel.includes("::before"), r.sel + " is not the still line");
  }
});
