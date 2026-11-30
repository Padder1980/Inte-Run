/**
 * "YOU HAVE TOLD US YOU ARE UNWELL" ONLY WHEN THE RUNNER HAS (2026-11-30).
 *
 * Found on an iPhone simulator: opening "Mobility flow (15′)" showed a Warm-up card reading "You have told us
 * you are unwell or sore enough that it is changing how you run…" to a runner who had said no such thing.
 * warmupCardFor returns null ON PURPOSE for mobility, strength, rest and cross-training sessions (no warm-up by
 * design), and the engine's buildWarmup returns null for any session with no running in it; warmupHtml read
 * every null as the illness gate. The owner's ruling, the same day:
 *  - a runner who has NOT said they are unwell sees nothing where that card was;
 *  - a runner who HAS said so (illness, or soreness "high") still sees the card on ANY session, word for word.
 *
 * Everything here is the real code: warmupHtml, warmupCardFor, warmupUnwell and sessionStages lifted out of the
 * built page with their dependencies DERIVED (never listed), run over real sessions from the engine's own session
 * library and plan generator, with the engine's real buildWarmup at the RC boundary. Only the app's globals
 * (state, profile, RC) are supplied.
 *
 * Run `node web/app.ts` first: this reads web/app.html.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { generatePlan } from "../src/plan/generate-plan.ts";
import { buildWarmup } from "../src/science/warmup.ts";
import { deriveTrainingPaces } from "../src/science/paces.ts";
import {
  crossTraining, generalStrengthSession, mobilitySession, restDay, strengthSession, vo2Session,
} from "../src/plan/session-templates.ts";
import type { Athlete, Goal } from "../src/domain/types.ts";

const HTML = readFileSync(new URL("../web/app.html", import.meta.url), "utf8");
const SRC = (() => {
  const marker = HTML.indexOf("function warmupHtml(");
  assert.ok(marker >= 0, "warmupHtml is not in the build — run node web/app.ts");
  return HTML.slice(HTML.lastIndexOf("<script>", marker) + 8, HTML.indexOf("</script>", marker));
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

/* The lift. The app's globals are the only stubs; every function they reach is the real one. */
const ROOTS = ["warmupHtml", "sessionStages"];
const STUB = new Set(["state", "profile", "RC", "PLAN", "RAW"]);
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
  const body =
    "const state = { subj: null, wx: null }, profile = { age: 45, status: 'regular' }, RC = { buildWarmup: null };\n" +
    [...consts].map(constStmt).join("\n") + "\n" + [...fns].map(fnBody).join("\n") + "\n" +
    "return { " + [...fns].join(", ") + ", __subj: (s) => { state.subj = s; }, __engine: (f) => { RC.buildWarmup = f; } };";
  return { api: new Function(body)() as any, fns: [...fns] };
}
const { api, fns: LIFTED } = lift();
api.__engine(buildWarmup);

/** The app's own defaults, as `state` ships them: a runner who has not said anything. */
const FINE = { soreness: "none", energy: "good", stress: "low", illness: "none" };
/** The exact sentence on the card. A change of MEANING here is the owner's to make (CLAUDE.md, clinical wording). */
const UNWELL = "You have told us you are unwell or sore enough that it is changing how you run.";

const paces = deriveTrainingPaces({ distanceMeters: 5000, timeSeconds: 1500 });
/** The four types with no warm-up by design, from the engine's own session library. */
const NO_WARMUP_BY_DESIGN: Array<[string, any]> = [
  ["mobility (Mobility flow)", mobilitySession(0)],
  ["mobility (Hips & ankles)", mobilitySession(1)],
  ["mobility (Foam roll & reset)", mobilitySession(2)],
  ["cross-training", crossTraining(40)],
  ["strength (general)", generalStrengthSession(0)],
  ["strength (plan)", strengthSession("base" as any, false, {})],
  ["rest", restDay()],
];
const interval = vo2Session(paces, 5);
/** sessionStages's two parts, as sessionSheetHtml puts them on the sheet. */
const staged = (s: any) => { const st = api.sessionStages(s, "var(--eff-easy)"); return st.lead + st.cards; };

test("the lift reached the real functions, the gate and the card share one test for 'unwell'", () => {
  for (const f of ["warmupHtml", "warmupCardFor", "warmupUnwell", "sessionStages"]) {
    assert.ok(LIFTED.includes(f), "the lift did not reach " + f + ": " + LIFTED.join(", "));
  }
  // One definition: the safety gate asks warmupUnwell, and so does the card. Two copies drift.
  assert.match(decomment(fnBody("warmupCardFor")), /unwell: warmupUnwell\(\)/, "the warm-up's gate no longer asks warmupUnwell");
  assert.match(decomment(fnBody("warmupHtml")), /warmupUnwell\(\)/, "the unwell card no longer asks the check-in");
  // The fixture is real: the interval session does get a warm-up, so the illness case below is the gate closing.
  api.__subj(FINE);
  const w = api.warmupCardFor(interval);
  assert.ok(w && w.phases && w.phases.length, "the interval fixture is not given a warm-up when the runner is fine");
});

test("a runner who has said nothing sees no unwell card on a session with no warm-up by design", () => {
  api.__subj(FINE);
  for (const [name, s] of NO_WARMUP_BY_DESIGN) {
    assert.equal(api.warmupCardFor(s), null, name + " was given a warm-up — the fixture no longer tests the null path");
    assert.equal(api.warmupHtml(s), "", name + ": the warm-up slot is not empty for a runner who is fine");
    if (s.exercises && s.exercises.length) continue; // the sheet lists these as exercises and never stages them
    const h = staged(s);
    assert.ok(!h.includes(UNWELL) && !h.includes("wu-card"), name + "'s staged sheet still carries the unwell card");
    // Nothing takes its place, and the steps still read 1, 2, 3 from the top: the work is stage 1.
    if (s.steps.length) assert.match(h, /^<details class="sd-stage" open><summary><span class="sd-sn"[^>]*>1<\/span>/, name + " does not open on its main set");
  }
});

test("a runner who has said nothing sees no unwell card on ANY session of a real plan", () => {
  api.__subj(FINE);
  const now = new Date(), iso = (d: Date) => d.toISOString().slice(0, 10);
  let seen = 0;
  const types = new Set<string>();
  for (const [experience, days] of [["beginner", 3], ["recreational", 5], ["competitive", 6]] as const) {
    const plan = generatePlan({
      experience, daysPerWeek: days, age: 45, sex: "m", includeStrength: true,
      recent: { distanceMeters: 5000, timeSeconds: 1500 },
    } as unknown as Athlete, {
      distance: "half", targetTimeSeconds: 6300,
      raceDateIso: iso(new Date(now.getTime() + 112 * 864e5)), startDateIso: iso(now),
    } as unknown as Goal, {});
    for (const s of plan.weeks.flatMap((w: any) => w.sessions || [])) {
      types.add(s.type);
      assert.ok(!api.warmupHtml(s).includes(UNWELL), (s.title || s.type) + " says the runner is unwell when they have not said so");
      seen++;
    }
  }
  assert.ok(seen > 100, "the sweep reached only " + seen + " sessions");
  for (const t of ["mobility", "strength", "easy", "long"]) assert.ok(types.has(t), "the plans carried no " + t + " session");
});

test("an engine error is not a medical message either", () => {
  api.__subj(FINE);
  api.__engine(() => { throw new Error("boom"); });
  try {
    assert.equal(api.warmupHtml(interval), "", "a failure inside the warm-up generator printed something");
  } finally { api.__engine(buildWarmup); }
});

test("a runner who HAS said they are unwell still sees the card, word for word, on every kind of session", () => {
  const reports: Array<[string, any]> = [
    ["illness: unwell", { ...FINE, illness: "unwell" }],
    ["illness: slight", { ...FINE, illness: "slight" }],
    ["soreness: high", { ...FINE, soreness: "high" }],
  ];
  for (const [said, subj] of reports) {
    api.__subj(subj);
    // A running session: the gate closes, so no warm-up at all, and the card says why.
    assert.equal(api.warmupCardFor(interval), null, said + ": the safety gate let a warm-up through");
    const run = api.warmupHtml(interval);
    assert.ok(run.includes('class="card wu-card"') && run.includes(UNWELL), said + ": the interval session lost its unwell card");
    assert.ok(run.includes("see how you feel tomorrow rather than warming up for this one."), said + ": the card's advice changed");
    assert.ok(staged(interval).includes(UNWELL), said + ": the interval session's sheet lost the unwell card");
    // The owner's ruling: the sessions with no warm-up by design carry it too, once the runner has said so.
    for (const [name, s] of NO_WARMUP_BY_DESIGN) {
      assert.ok(api.warmupHtml(s).includes(UNWELL), said + ": " + name + " no longer shows the unwell card");
    }
  }
  api.__subj(FINE);
});
