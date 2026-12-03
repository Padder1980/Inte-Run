// Two asks from the owner on 2026-11-29, the day the redesigned plan setup shipped:
//   * "some of the new wizard screens have sections where there isn't a consistent design or gap in between sections…
//     this needs to be premium in design in all areas" — one spacing rhythm for every step;
//   * "there needs to be a clear option to turn off the strength training sessions as part of the plan. This needs to be a
//     clear toggle on and off at all times in the plan page and should be asked in the wizard."
// Lifted from the BUILT page over the real engine (RC).
import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import * as RC from "../web/entry.ts";

const html = readFileSync(fileURLToPath(new URL("../web/app.html", import.meta.url)), "utf8");
const at0 = html.indexOf("function wizStepIds(");
assert.ok(at0 >= 0, "wizStepIds is not in the build — run node web/app.ts");
const SRC = html.slice(html.lastIndexOf("<script>", at0) + 8, html.indexOf("</script>", at0));
const CSS = html.slice(html.indexOf("<style>"), html.indexOf("</style>"));
const decomment = (s: string) => s.replace(/^\s*\/\/.*$/gm, "").replace(/^\s*\/\*[\s\S]*?\*\//gm, "");
function fnBody(name: string): string {
  const at = SRC.indexOf("\nfunction " + name + "(");
  assert.ok(at >= 0, "no function " + name + " in the build");
  let d = 0;
  for (let i = SRC.indexOf("{", at); i < SRC.length; i++) {
    if (SRC[i] === "{") d++;
    else if (SRC[i] === "}") { d--; if (!d) return SRC.slice(at + 1, i + 1); }
  }
  throw new Error("unbalanced braces in " + name);
}
// ⚠️ RESTATED FOR R2 (2026-12-03): the step list also asks the goal card's two questions — is "What is this plan for?"
// asked (an adult), and is the plan for a race — so the harness answers them, for the three plans there are. The rhythm
// test below sweeps all three, so the two new pages (aim, race) are held to sections like every other step.
const KINDS = [{ asked: true, noRace: false }, { asked: true, noRace: true }, { asked: false, noRace: false }];
const mkIds = (st: string, cr: string, personalized: boolean, k = KINDS[0]!): string[] => new Function("S", "C", "P", "K",
  "let profile = { personalized: P }; let draft = { status: S, canrun: C };" +
  "function isBeginnerStatus(x) { return x === 'new' || x === 'building'; }" +
  "function goalKindAsked() { return K.asked; } function goalNoRaceNow() { return K.noRace; }" + fnBody("wizStepIds") + "; return wizStepIds();")(st, cr, personalized, k);

test("one spacing rhythm: every step is built from sections, and the sections own the spacing", () => {
  // The stylesheet: sections stack var(--s4) apart with a hairline; everything inside one is var(--s3) apart; nothing
  // inside a section keeps a margin of its own (the screener alone keeps its designed spacing).
  for (const rule of [".wz-body { display: flex; flex-direction: column; gap: var(--s4); }",
    ".wz-sec { display: flex; flex-direction: column; gap: var(--s3); }",
    ".wz-sec:not(.wz-sec-raw) > * { margin: 0; }",
    ".wz-sec + .wz-sec { border-top: 1px solid var(--line); padding-top: var(--s4); }"]) {
    assert.ok(CSS.includes(rule), "the rhythm lost: " + rule);
  }
  // Every step the wizard can show (derived from the real step list) is drawn as sections — the summary as its own stack.
  const body = decomment(fnBody("wizBody"));
  const ids = new Set<string>();
  for (const st of ["", "new", "building", "regular", "competitive"]) for (const cr of ["", "no", "20", "30"]) for (const k of KINDS) mkIds(st, cr, false, k).forEach((i) => ids.add(i));
  for (const id of ["aim", "race"]) assert.ok(ids.has(id), "the sweep never reached the " + id + " page");
  for (const id of ids) {
    const at = body.indexOf('if (id === "' + id + '")');
    assert.ok(at >= 0, "no branch for step " + id);
    const next = body.indexOf("\n  if (id === ", at + 10);
    const branch = body.slice(at, next < 0 ? body.length : next);
    if (id === "summary") assert.match(branch, /class="wz-summary"/);
    else assert.match(branch, /wzSec\(|class="wz-sec/, "step " + id + " is not built from sections, so its spacing is its own");
  }
  // The body is the stack: viewWizard puts every step inside .wz-body.
  assert.match(decomment(fnBody("viewWizard")), /<div class="wz-body">' \+ wizBody\(id, p, st\) \+ '<\/div>'/);
  // And the old one-off margins that made panels touch the card above are gone.
  assert.ok(!/\.wz-means \{ margin: 0 0 var\(--s3\)/.test(CSS) && !/\.wz-q2 \{/.test(CSS), "an ad-hoc wizard margin is back");
});

test("BLOCKER: the wizard asks about strength, on every plan, and the answer is the plan's own strength answer", () => {
  for (const p of [true, false]) for (const st of ["new", "building", "regular", "competitive"]) for (const k of KINDS) {
    const ids = mkIds(st, "30", p, k);
    assert.ok(ids.includes("strength") && ids.indexOf("strength") > ids.indexOf("plan") && ids.indexOf("strength") < ids.indexOf("summary"),
      "strength is not asked in 'Your week' for " + st);
  }
  // Drawn: Yes / No, a count only when it is on, never more than a 12–17 runner's limit.
  const box = (age: number | null, strength: string) => new Function("RC", "A", "N",
    "let profile = { personalized: true, status: 'regular' }; let draft = { status: 'regular', strength: N, __f: {} };" +
    "const esc = (x) => String(x); const currentAgeAnswer = () => A; const strMinVal = () => '45';" +
    "function isBeginnerStatus(x) { return x === 'new' || x === 'building'; }" +
    "function strengthDaysOf(p) { return 2; }" +
    ["wzSec", "wzWhy", "wzOpts", "wzMeans", "seg", "wizStrengthOn", "wizStrengthMeans", "wizBody"].map(fnBody).join("\n") +
    "; return wizBody('strength', profile, 'regular');")(RC, age, strength) as string;
  const on = box(null, "2");
  assert.match(on, /data-set="strengthOn"[\s\S]*data-v="1"[\s\S]*Yes, include strength[\s\S]*data-v="0"[\s\S]*No, running only/);
  assert.match(on, /data-set="strength"/, "no count is offered when strength is on");
  const counts = (h: string) => [...h.slice(h.indexOf('data-set="strength"')).matchAll(/data-v="(\d)"/g)].map((m) => Number(m[1]));
  assert.deepEqual(counts(on), Array.from({ length: RC.STRENGTH_MAX_PER_WEEK }, (_, i) => i + 1));
  const youth = box(13, "2");
  assert.ok(Math.max(...counts(youth)) <= RC.youthLimitsFor(13)!.maxStrengthSessions, "a 13-year-old is offered more strength than their limit");
  const off = box(null, "0");
  assert.doesNotMatch(off, /data-set="strength"/, "a count is asked with strength off");
  assert.match(off, /Running only — no strength sessions in your plan/);
  // Yes/No flips the SAME count the profile form saves, and remembers it.
  const seg = decomment(fnBody("bindSegButtons"));
  assert.match(seg, /if \(s\.dataset\.set === "strengthOn"\) \{[\s\S]*draft\.strLast = draft\.strength; draft\.strength = "0";[\s\S]*draft\.strength = draft\.strLast \|\|/);
  assert.match(decomment(fnBody("draftFromForm")), /const strengthDays = Math\.max\(0, Math\.min\(RC\.STRENGTH_MAX_PER_WEEK, Number\(draft\.strength\) \|\| 0\)\);/);
});

test("BLOCKER: the Plan page always shows a strength switch that really turns strength on and off", () => {
  // Shown in the plan header for both kinds of plan, as an accessible switch — and only for the runner's own plan.
  const head = decomment(fnBody("planHeadHtml"));
  assert.equal((head.match(/strengthToggleHtml\(\)/g) || []).length, 3, "the switch is missing from a kind of plan header");
  const row = (personalized: boolean, days: number) => new Function("RC", "P", "D",
    "let profile = { personalized: P, strengthDays: D };" + ["strengthDaysOf", "strengthToggleHtml"].map(fnBody).join("\n") +
    "; return strengthToggleHtml();")(RC, personalized, days) as string;
  assert.equal(row(false, 2), "", "the example plan offers a switch that would save a profile and end the first run");
  assert.match(row(true, 2), /id="strToggle"[^>]*role="switch" aria-checked="true"/);
  assert.match(row(true, 2), /2 sessions a week in your plan/);
  assert.match(row(true, 0), /aria-checked="false"[\s\S]*|Off — your plan is running only/);
  assert.match(row(true, 0), /Off — your plan is running only/);
  // Wired with the plan's other controls.
  assert.match(SRC, /const st = \$\("strToggle"\); if \(st\) st\.onclick = \(\) => setStrengthOn\(!\(strengthDaysOf\(profile\) > 0\)\);/);
  // The rebuild is the profile form's own: applyProfile (pure), adoptPlan (commits), the undo snapshot BEFORE the commit,
  // today's ticks kept, and an undo that puts the plan back.
  const set = decomment(fnBody("setStrengthOn"));
  const order = ["applyProfile(pf)", "const undoSnap", "planMoment(", "adoptPlan(out)", "seedDone(); restoreTicks(keptTicks); saveProfileStore();", "toastUndo("];
  let at = -1;
  for (const o of order) { const i = set.indexOf(o, at + 1); assert.ok(i > at, "setStrengthOn lost or reordered " + o); at = i; }
  assert.match(set, /strengthDaysLast: was > 0 \? was : profile\.strengthDaysLast/, "turning it off forgets the count");
  // And a profile edit keeps the remembered count (the whole-object rule).
  assert.match(decomment(fnBody("draftFromForm")), /strengthDaysLast: strengthDays > 0 \? strengthDays : \(profile\.strengthDaysLast \|\| undefined\),/);
});

test("turning strength off changes no run: the engine's weeks differ only by their strength sessions", () => {
  // The toast says "your runs are unchanged": hold the engine to it, at every level and day count. (A strength day with no
  // strength becomes a rest day — a placeholder, not a run — so rest days are not compared.)
  const goal = { distance: "half" as const, targetTimeSeconds: 6720, raceDateIso: "2027-05-16", startDateIso: "2026-11-30" };
  for (const experience of ["beginner", "recreational", "competitive"] as const) for (const daysPerWeek of [3, 4, 5, 6]) {
    const ath = (includeStrength: boolean) => ({ experience, daysPerWeek, includeStrength, longRunDay: 6, weeklyVolumeKmCurrent: 25,
      recent: { distanceMeters: 5000, timeSeconds: 1500 } });
    const runs = (on: boolean) => {
      const p = RC.generatePlan(ath(on) as never, goal as never);
      return { runs: JSON.stringify(p.weeks.map((w) => w.sessions.filter((s) => s.type !== "strength" && s.type !== "rest").map((s) => [s.type, s.dayOfWeek, s.estimatedDurationSeconds]))),
        strength: p.weeks.reduce((n, w) => n + w.sessions.filter((s) => s.type === "strength").length, 0) };
    };
    const on = runs(true), off = runs(false);
    assert.equal(off.runs, on.runs, experience + " on " + daysPerWeek + " days: turning strength off changed a run");
    assert.ok(on.strength > 0 && off.strength === 0, experience + " on " + daysPerWeek + " days: the switch did nothing");
  }
});
