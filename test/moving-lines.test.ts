/**
 * THE MOVING LINE (owner, 2026-11-30): "a moving line that circulates the buttons on pages where they exist ... using
 * the primary colours of the app", round "the current week ... on the plan page along with the current day on 'this
 * week'", and round a session's steps when its sheet opens — then, the same day, after seeing them: "moving at a
 * consistent pace", and for the session outline "one moving line" whose "blue and red colours merge into each other".
 *
 * The first build turned a conic gradient, which sweeps a constant ANGLE: on a rectangle the light rushed along the far
 * edges and crawled round the near ones. The line is now an SVG outline whose light is a run of dashes sliding along it.
 *
 * What this file holds the build to, with the real functions lifted out of the built page:
 *  1. A STEADY PACE: every green light covers the same pixels per second (bar the shortest lap), the dashes slide by
 *     exactly one line length per lap, linearly, and the line's length is the rounded rectangle's real perimeter.
 *  2. The session outline is ONE light, blue at its head melting into red behind, the long way round the colour wheel.
 *  3. The green ones are two long lights, nearly touching, in --accent-bright (a brighter brand green, four theme blocks)
 *     — never --mark, which means "live or unseen" here, nor a --signal green, which is for dark media.
 *  4. Every green action button, this week (row and opened out) and today wear it; the quieter buttons do not.
 *  5. Drawn by observers started ONCE at launch, never from wire(); a green light runs on the document's clock.
 *  6. Reduced motion draws none; nothing moves; the conic-gradient build is gone.
 *
 * Run `node web/app.ts` first: this reads web/app.html.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const HTML = readFileSync(fileURLToPath(new URL("../web/app.html", import.meta.url)), "utf8");
const SRC = (() => {
  const at = HTML.indexOf("function mlinePlan(");
  assert.ok(at >= 0, "mlinePlan is not in the build — run node web/app.ts");
  return HTML.slice(HTML.lastIndexOf("<script>", at) + 8, HTML.indexOf("</script>", at));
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
function constLine(name: string): string {
  const m = SRC.match(new RegExp("^const " + name + "\\b[^;]*;", "m"));
  assert.ok(m, "no const " + name + " in the build");
  return m![0];
}
const decomment = (s: string) =>
  s.replace(/^\s*\/\*[\s\S]*?\*\//gm, " ").replace(/(^|[^:'"\\])\/\/[^\n]*/g, "$1 ");

/** The planner and the geometry, exactly as built, with their own constants. */
const api = new Function(
  constLine("MLINE_SPEED") + "\n" + constLine("MLINE_DETAIL_LAP") + "\n" +
  fnBody("mlineRect") + "\n" + fnBody("mlinePlan") + "\n" + fnBody("mlineDash") +
  "\nreturn { mlineRect, mlinePlan, mlineDash, MLINE_SPEED, MLINE_MIN_LAP, MLINE_DETAIL_LAP, MLINE_DETAIL_LAPS };")() as any;

type Rule = { sel: string; body: string; at: string[] };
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
const decls = (r: Rule) => r.body.split(";").map((d) => d.trim()).filter(Boolean).map((d) => {
  const k = d.indexOf(":");
  return [d.slice(0, k).trim(), d.slice(k + 1).trim()] as [string, string];
});
const sels = (r: Rule) => r.sel.split(",").map((s) => s.replace(/\s+/g, " ").trim());
/** A rounded rectangle's perimeter worked out here, independently: four straight runs and four quarter circles. */
const perimeter = (w: number, h: number, r: number) => 2 * (w - 2 * r) + 2 * (h - 2 * r) + 2 * Math.PI * r;

test("a steady pace: every green light covers the same ground each second, along a line as long as the outline", () => {
  const { mlinePlan, mlineRect, mlineDash, MLINE_SPEED, MLINE_MIN_LAP } = api;
  // Real sizes: today's day, a paired yes, the guide's Next, a full-width button, this week's row, a week opened out.
  const ELEMENTS: Array<[string, number, number, number]> = [["day", 47, 74, 14], ["yes", 160, 44, 12], ["next", 92, 38, 11],
    ["button", 343, 52, 14], ["pill", 343, 52, 999], ["week row", 343, 70, 18], ["week open", 343, 560, 18]];
  const speeds: number[] = [];
  for (const [what, w0, h0, r0] of ELEMENTS) {
    // Drawn as mlineDraw draws a green line: right against the element (gap = half the stroke), so its corner IS the element's.
    const g = mlineRect(w0, h0, r0, 1, 2);
    assert.ok(Math.abs(g.rx - Math.min(r0, Math.min(w0, h0) / 2)) < 1e-9, what + ": the line's corner is not the element's own");
    assert.ok(Math.abs(g.len - perimeter(g.w, g.h, g.rx)) < 1e-6, what + ": the line's length is not its outline's");
    const plan = mlinePlan(g.len, "green");
    const speed = g.len / (plan.lap / 1000);
    if (plan.lap > MLINE_MIN_LAP) speeds.push(speed);
    else assert.ok(speed <= MLINE_SPEED + 1e-9, what + ": a small element races round faster than the rest");
    // Two lights, opposite, each a run of equal dashes laid end to end — so its length never stretches — and each nearly
    // half the line, so they all but touch as they circle ("much longer ... almost touching each other").
    const heads = plan.segs.filter((s: any, i: number) => i === 0 || Math.abs(s.offset - plan.segs[i - 1].offset - plan.segs[i - 1].dash) > 1e-9);
    assert.equal(heads.length, 2, what + ": not two lights");
    assert.ok(Math.abs(heads[1].offset - g.len / 2) < 1e-9, what + ": the two lights are not opposite");
    const dashes = new Set(plan.segs.map((s: any) => s.dash.toFixed(9)));
    assert.equal(dashes.size, 1, what + ": the dashes are not one length");
    const light = plan.segs.length / 2 * plan.segs[0].dash, gap = g.len / 2 - light;
    assert.ok(gap > 0 && gap <= 14 + 1e-9, what + ": the lights are " + gap.toFixed(1) + "px apart, not nearly touching");
  }
  assert.ok(speeds.length >= 4, "too few elements were above the shortest lap to compare paces");
  for (const s of speeds) assert.ok(Math.abs(s - MLINE_SPEED) < 1e-6, "a light moves at " + s.toFixed(1) + " px/s, not " + MLINE_SPEED);

  // "Too much of a gap", then "still a gap": a green line lies ON its element's edge — centred on its border where it has
  // one, so the light covers the border instead of running beside it as a second line.
  const dr = decomment(fnBody("mlineDraw"));
  assert.match(dr, /const detail = kind === "detail", stroke = detail \? 2\.5 : 2, gap = detail \? 4 : stroke \/ 2 - bt \/ 2;/,
    "a green line no longer lies on its element's border");
  for (const bw of [0, 1, 1.5]) {
    const gap = 2 / 2 - bw / 2;                       // as mlineDraw works it out
    const centreOutside = gap - 2 / 2;                // where mlineRect puts the stroke's centre line
    assert.ok(Math.abs(centreOutside + bw / 2) < 1e-9, "with a " + bw + "px border the light's centre is not on the border's middle");
    const g = mlineRect(343, 52, 18, gap, 2);
    assert.ok(Math.abs(g.rx - (18 - bw / 2)) < 1e-9, "with a " + bw + "px border the light's corner is not the border's own");
  }
  // ⚠️ Placed from the OUTER edge: left/top are measured from the padding edge, so the border comes off them...
  assert.match(dr, /"left:" \+ \(-gap - bl\) \+ "px;top:" \+ \(-gap - bt\) \+ "px;width:" \+ \(w0 \+ 2 \* gap\) \+ "px;height:" \+ \(h0 \+ 2 \* gap\) \+ "px"/,
    "the line is placed from the padding edge, a border's width down and right of where it belongs");
  // ...and at the element's exact size: offsetWidth/Height round (a 63.5px card read as 64).
  assert.match(dr, /const w0 = box && box\.inlineSize \? box\.inlineSize : el\.offsetWidth, h0 = box && box\.blockSize \? box\.blockSize : el\.offsetHeight;/,
    "the line is sized from rounded offsets, not the element's exact box");
  assert.match(decomment(fnBody("mlineStart")), /const b = e\.borderBoxSize;\s*mlineDraw\(e\.target, mlineKind\(e\.target\), b \? \(b\[0\] \|\| b\) : null\);/,
    "the size observer no longer hands the line the element's exact border-box size");
  // ...and the drawing slides the whole light by exactly one line length per lap, linearly: ONE animation on the group,
  // each segment's place written into its own dash pattern (one animation per segment was 112 on Today alone).
  const draw = decomment(fnBody("mlineDraw"));
  assert.match(draw, /grp\.animate\(\[\{ strokeDashoffset: "0px" \}, \{ strokeDashoffset: \(-len\) \+ "px" \}\],\s*\{ duration: plan\.lap, iterations: detail \? MLINE_DETAIL_LAPS : Infinity, easing: "linear" \}\)/,
    "the light no longer slides one line length a lap, linearly, as one");
  assert.ok(!/\br\.animate\(/.test(draw), "each segment is animated on its own again");
  assert.match(draw, /";stroke-dasharray:" \+ mlineDash\(len, s\)/, "a segment's dash pattern is not mlineDash's");
  for (const L of [250, 800, 1640]) {
    for (const kind of ["green", "detail"]) {
      const segs = mlinePlan(L, kind).segs;
      const starts = segs.map((s: any) => {
        const parts = mlineDash(L, s).split(" ").map(Number);
        assert.equal(parts.length, 4, "a dash pattern is not nothing, gap, dash, rest");
        assert.equal(parts[0], 0, "a dash pattern starts with a visible dash");
        assert.ok(Math.abs(parts.reduce((a: number, b: number) => a + b, 0) - L) < 1e-6, "a dash pattern is not one line long");
        assert.ok(parts.every((x: number) => x >= -1e-9), "a dash pattern has a negative part");
        return parts[1];
      });
      // Consecutive segments of one light abut, head first (each one dash behind the one before it).
      for (let i = 1; i < segs.length; i++) {
        if (Math.abs(segs[i].offset - segs[i - 1].offset - segs[i - 1].dash) > 1e-9) continue; // the next light's head
        assert.ok(Math.abs(starts[i - 1] - starts[i] - segs[i].dash) < 1e-6, kind + " " + L + ": segment " + i + " does not sit right behind the one before");
      }
    }
  }
  assert.match(draw, /const real = probe\.getTotalLength\(\); if \(real > 0\) len = real;/, "the line's length is not the browser's own measure of it");
});

test("the session outline is ONE light, blue at its head melting into red behind, the long way round the wheel", () => {
  const { mlinePlan, MLINE_DETAIL_LAP } = api;
  const plan = mlinePlan(1640, "detail");
  assert.equal(plan.lap, MLINE_DETAIL_LAP, "the outline's lap is not its own steady time");
  plan.segs.forEach((s: any, i: number) => {
    if (i) assert.ok(Math.abs(s.offset - plan.segs[i - 1].offset - plan.segs[i - 1].dash) < 1e-9, "the outline's light is in more than one piece");
  });
  const pct = plan.segs.map((s: any) => {
    const m = s.colour.match(/^color-mix\(in srgb, color-mix\(in oklch longer hue, var\(--eff-hard\) (\d+)%, var\(--steady\)\) (\d+)%, transparent\)$/);
    assert.ok(m, "a segment of the outline's light is not a blend of the blue and the red: " + s.colour);
    return [Number(m![1]), Number(m![2])];
  });
  assert.equal(pct[0]![0], 0, "the head is not the blue");
  assert.equal(pct[pct.length - 1]![0], 100, "the tail is not the red");
  for (let i = 1; i < pct.length; i++) assert.ok(pct[i]![0] >= pct[i - 1]![0], "the blend does not run steadily from blue to red");
  assert.equal(pct[0]![1], 100, "the head is not at full strength");
  assert.ok(pct[pct.length - 1]![1] < 30, "the tail does not fade");
});

test("the green lights are the brighter brand green, declared in all four theme blocks", () => {
  const plan = api.mlinePlan(800, "green");
  const colours = [...new Set(plan.segs.map((s: any) => s.colour.replace(/ \d+%, transparent\)$/, "")))];
  assert.deepEqual(colours, ["color-mix(in srgb, var(--accent-bright)"], "the green lights paint with something other than the brighter brand green");
  assert.ok(!/--signal-/.test(fnBody("mlinePlan")), "the lights use a signal green, which DESIGN.md keeps for dark media");
  assert.ok(!/--mark/.test(fnBody("mlinePlan")), "the lights use the brand-mark teal, which means live or unseen");
  const blocks: Array<[string, (r: Rule) => boolean]> = [
    [":root", (r) => r.sel === ":root" && !r.at.length],
    ["prefers-color-scheme: dark", (r) => r.sel === ":root" && r.at.some((a) => /prefers-color-scheme:\s*dark/.test(a))],
    ['[data-theme="light"]', (r) => r.sel === ':root[data-theme="light"]'],
    ['[data-theme="dark"]', (r) => r.sel === ':root[data-theme="dark"]'],
  ];
  for (const [name, pick] of blocks) {
    const declared = new Set(RULES.filter(pick).flatMap((r) => decls(r).map(([k]) => k)));
    for (const v of ["--accent-bright", "--steady", "--eff-hard"]) assert.ok(declared.has(v), v + " is not declared in the " + name + " block");
  }
});

test("every green action button, this week and today wear it — the quieter buttons do not", () => {
  const green = (SRC.match(/^const MLINE_GREEN = ([\s\S]*?);$/m) || [])[1];
  assert.ok(green, "MLINE_GREEN is not in the build");
  const list = (new Function("return " + green)() as string).split(",").map((s) => s.trim());
  const base = list.map((s) => s.replace(/:not\([^)]*\)/g, ""));
  for (const want of [".primary", ".ui-bar-wrap.go .ui-bar-btn", ".ui-hero-act", ".act-pair > .ap-yes", ".guide-next",
    ".fit-banner .fb-yes", ".wk-sum.cur", ".wk-open.cur", ".weekstrip .d.today"]) {
    assert.ok(base.includes(want), want + " has no moving line");
  }
  const primary = list.find((s) => s.startsWith(".primary"))!;
  for (const quiet of [".road-later", ".share-btn", "[disabled]", '[style*="background"]']) {
    assert.ok(primary.includes(":not(" + quiet + ")"), "a " + quiet + " primary button wears the line");
  }
  assert.ok(list.find((s) => s.includes(".ui-bar-btn"))!.includes(":not([disabled])"), "a disabled Start bar wears the line");
  assert.match(SRC, /^const MLINE_DETAIL = "\.sd-detail\.play";$/m, "the session outline's light no longer waits for .play");
  // Reachability: each class is really rendered, in the state the line keys on.
  const src = decomment(SRC);
  assert.ok((src.match(/class="primary"/g) || []).length > 20, "the .primary buttons are no longer rendered");
  const repainted = [...SRC.matchAll(/<button class="primary"[^>]*style="[^"]*background[^"]*"/g)].map((m) => m[0]);
  assert.ok(repainted.some((t) => /#d94b3a/.test(t)) && repainted.some((t) => /var\(--surface-2\)/.test(t)),
    "the repainted buttons the exclusion exists for (the red delete confirm, grey Cancel) were not found");
  assert.match(src, /start:\s*\{[^}]*tone: "go"/, "the sheet's Start bar is not go-toned, so its line never shows");
  assert.match(src, /'<div class="ui-bar-wrap ' \+ st\.tone \+ '">'/, "the action bar no longer carries its tone class");
  assert.match(src, /class="ui-hero-act"/, "Today's View session button is no longer .ui-hero-act");
  assert.match(fnBody("weekSummaryRow"), /\(cur \? " cur" : ""\)/, "this week's row no longer carries .cur");
  assert.match(decomment(fnBody("weekList")), /card wk-open[\s\S]*TODAY_IN_PLAN && w\.index === curWeekNo\(\) \? " cur" : ""/,
    "this week opened out no longer carries .cur, so it loses its line");
  assert.match(decomment(fnBody("weekStrip")), /cur && TODAY_IN_PLAN && i === TODAY_DOW \? " today" : ""/, "today's day no longer carries .today");
  // Every element it draws on can hold an absolute child.
  const pos = RULES.filter((r) => !r.at.length && /position:\s*relative/.test(r.body) && sels(r).includes(".wk-sum.cur") && sels(r).includes(".weekstrip .d.today"));
  assert.equal(pos.length, 1, "the elements' position rule is missing");
  for (const b of base.filter((x) => x !== ".ui-bar-wrap.go .ui-bar-btn")) assert.ok(sels(pos[0]!).includes(b), b + " is not positioned for its line");
  // Position, for the absolute line; isolation, so its glow (z-index -1) sits behind the element's words but in front of
  // the card it stands on. Nothing that moves or resizes anything.
  assert.deepEqual(decls(pos[0]!).map(([k]) => k), ["position", "isolation"], "the position rule changes more than position and stacking");
  assert.match(pos[0]!.body, /isolation:\s*isolate/, "the elements are not their own stacking context, so the glow falls behind the card");
});

test("drawn by observers started once at launch, never from wire(), and a green light keeps the document's clock", () => {
  const src = decomment(SRC);
  assert.equal((src.match(/try \{ mlineStart\(\); \} catch \(e\) \{\}/g) || []).length, 1, "the moving lines are not started exactly once");
  assert.match(decomment(fnBody("mlineStart")), /^function mlineStart\(\) \{\s*if \(MLINE_MO \|\| typeof MutationObserver === "undefined"\) return;/,
    "mlineStart can start a second set of observers");
  assert.ok(!/mline/.test(decomment(fnBody("wire"))), "wire() touches the moving lines — it runs after every render");
  // Its own SVGs never wake it, or drawing one would schedule another scan for ever.
  assert.match(decomment(fnBody("mlineStart")), /if \(recs\.every\(\(r\) => r\.type === "childList" && \[\.\.\.r\.addedNodes, \.\.\.r\.removedNodes\]\.every\(own\)\)\) return;/,
    "the observer is woken by the moving lines' own SVGs");
  const draw = decomment(fnBody("mlineDraw"));
  assert.match(draw, /if \(had && had\.dataset\.k === key\) return;/, "an unchanged element's line is rebuilt, restarting its light");
  assert.match(draw, /const t0 = detail \? [^;]*: 0;/, "a green light no longer starts on the document's clock");
  assert.match(draw, /a\.startTime = t0;/, "the lights' start time is not set");
});

test("reduced motion draws none of them, nothing moves, and the conic-gradient build is gone", () => {
  assert.match(decomment(fnBody("mlineDraw")), /if \(!el\.isConnected \|\| !kind \|\| mlineReduced\(\)\) \{ mlineClear\(el\); return; \}/,
    "a line is drawn under prefers-reduced-motion");
  const rm = RULES.filter((r) => r.at.some((a) => /prefers-reduced-motion:\s*reduce/.test(a)) && /display:\s*none/.test(r.body)).flatMap(sels);
  assert.ok(rm.includes("svg.mline"), "the stylesheet does not hide the lines under prefers-reduced-motion");
  const svg = RULES.find((r) => !r.at.length && r.sel === "svg.mline");
  assert.ok(svg, "the svg.mline rule is missing");
  assert.match(svg!.body, /position:\s*absolute/, "the line is in the flow");
  assert.match(svg!.body, /pointer-events:\s*none/, "the line can take a tap meant for the button");
  // Placed outside the element from its own size, inline, so an icon rule (.primary svg's 18px) cannot shrink it.
  assert.match(decomment(fnBody("mlineDraw")), /"px;width:" \+ \(w0 \+ 2 \* gap\) \+ "px;height:" \+ \(h0 \+ 2 \* gap\) \+ "px"/,
    "the line's box is not the element's grown by the gap");
  for (const gone of [/rrSpin/, /@property --rr\b/, /--rr-r/, /--sdo\b/, /sdoSpin/, /sd-lights/, /syncMovingLines/, /var\(--ma\)/]) {
    assert.ok(!gone.test(CSS) && !gone.test(decomment(SRC)), "a piece of the angle-swept build is still here: " + gone);
  }
});

test("every line glows and breathes, subtly, and the outline's light takes its rounded corner from the still line", () => {
  const draw = decomment(fnBody("mlineDraw"));
  // A wider, blurred copy behind each crisp line — the green ones held a little below full strength.
  const green = draw.match(/: \[\{ cls: "mline glow", width: stroke \* ([\d.]+), op: ([\d.]+) \}, \{ cls: "mline", width: stroke, op: ([\d.]+) \}\];/);
  assert.ok(green, "the green lines have no glow layer under their crisp line");
  // "The glowing element ... needs to be far more subtle": a faint, narrow glow, well below the line it lights.
  const [gw, gop, lop] = [Number(green![1]), Number(green![2]), Number(green![3])];
  assert.ok(gop > 0 && gop <= 0.25, "the green glow is at " + gop + " — not subtle");
  assert.ok(gw <= 2, "the green glow band is " + gw + "x the line — too wide to be subtle");
  assert.ok(lop > gop, "the green glow outshines its own line");
  assert.match(draw, /const layers = detail \? \[\{ cls: "mline glow"/, "the session outline has no glow");
  assert.match(draw, /grp\.setAttribute\("style", "opacity:" \+ layer\.op\);/, "a layer's strength is not applied");
  const glow = RULES.find((r) => !r.at.length && r.sel === "svg.mline.glow");
  assert.ok(glow && /filter:\s*blur\(\d+px\)/.test(glow.body) && /z-index:\s*-1/.test(glow.body), "the glow is not blurred, behind the element's content");
  // A slow breath on every green line, on the document's clock, for ever; the outline breathes within its three laps.
  assert.match(draw, /if \(!detail\) \{\s*try \{\s*const br = svg\.animate\(\[\{ opacity: 1 \}, \{ opacity: 0\.55 \}\], \{ duration: 2800, iterations: Infinity, direction: "alternate", easing: "ease-in-out" \}\);\s*br\.startTime = 0;/,
    "the green lines do not breathe, or their breath is not on the document's clock");
  assert.match(draw, /opacity: 0\.7, offset: 0\.25/, "the session outline's light no longer breathes");
  // ⚠️ "Why isn't the corner rounded?" — .sd-detail is a plain block with no radius; its ::before (the still line) has one.
  assert.match(draw, /const r0 = detail \? Math\.max\(0, \(parseFloat\(getComputedStyle\(el, "::before"\)\.borderTopLeftRadius\) \|\| 0\) - gap\)/,
    "the outline's light no longer takes its corner from the still line, so it can be square while the line is round");
  const wrap = RULES.find((r) => !r.at.length && r.sel === ".sd-detail");
  assert.ok(wrap && !/border-radius/.test(wrap.body), "the outline's wrapper has a radius of its own — the light's corner rule assumes it has none");
  const still = RULES.find((r) => !r.at.length && r.sel === ".sd-detail::before");
  assert.ok(still && /border-radius:\s*calc\(var\(--r-card\) \+ var\(--s1\)\)/.test(still.body), "the still line's corner is not the cards' plus the gap");
  // ...and, with the corner the still line gives it, the light's line is round, concentric with the cards (18px + 4px).
  const g = api.mlineRect(343, 600, 22 - 4, 4, 2.5);
  assert.ok(Math.abs(g.rx - (18 + 4 - 1.25)) < 1e-9, "the outline's light is not concentric with the cards: rx " + g.rx);
});
