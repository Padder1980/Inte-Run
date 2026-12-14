/**
 * THE GOAL PACE THAT BUILDS, END TO END IN THE APP (owner, 2026-12-01).
 *
 * The engine builds race pace from the pace today's fitness predicts toward the goal, starting at the week the fitness
 * was measured (`GenerateOptions.fitnessAsOfIso`, `goalRaceForWeek`). That date exists only in the app: `saveProfileStore`
 * stamps it whenever the 5 km anchor or the 2 km trial changes, and `applyProfile` hands it over. Every guard here RUNS
 * the shipped functions out of the built page — the project's lesson that a thing that works is not a thing anything
 * uses (`predictRaceTimeWithEndurance` shipped wired to nothing once).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { generatePlan } from "../src/plan/generate-plan.ts";
import { ageAnswer } from "../src/domain/youth.ts";
import { availableDaysOf } from "../src/domain/available-days.ts";

const PAGE = readFileSync(new URL("../web/app.html", import.meta.url), "utf8");

/** A top-level function's source out of the built page, brace-matched. */
function fnOf(name: string): string {
  const at = PAGE.indexOf("\nfunction " + name + "(");
  assert.ok(at > 0, "no function " + name + " in the built page");
  let d = 0;
  for (let i = PAGE.indexOf("{", at); i < PAGE.length; i++) {
    if (PAGE[i] === "{") d++;
    else if (PAGE[i] === "}") { d--; if (!d) return PAGE.slice(at + 1, i + 1); }
  }
  return assert.fail(name + " has no matching close brace");
}
/** Line comments out, so a guard is not satisfied by a comment quoting what it looks for. */
const nocomment = (src: string) => src.split("\n").map((l) => l.replace(/^\s*\/\/.*$/, "")).join("\n");
function lift<T>(names: string[], ret: string, scope: Record<string, unknown>): T {
  const keys = Object.keys(scope);
  // eslint-disable-next-line no-new-func
  return new Function(...keys, names.map(fnOf).join("\n") + "\nreturn " + ret + ";")(...keys.map((k) => scope[k])) as T;
}
const RUNNER_STATE_FIELDS = JSON.parse("[" + /const RUNNER_STATE_FIELDS = \[([^\]]*)\]/.exec(PAGE)![1]!.replace(/\s+/g, " ") + "]");

/** The app's save, with a store we can read, and a clock we set. */
function saver(profile: Record<string, unknown>, today: string) {
  const store: Record<string, string> = {};
  const localStorage = { setItem: (k: string, v: string) => { store[k] = v; }, getItem: (k: string) => store[k] ?? null };
  const save = lift<() => void>(["saveProfileStore", "fitSigOf"], "saveProfileStore",
    { profile, localStorage, RUNNER_STATE_FIELDS, todayIso: () => today, Date });
  return { save, store };
}

test("BLOCKER: the fitness date is stamped where the profile is saved — never today for a profile from before", () => {
  // ⚠️ A PROFILE FROM BEFORE THIS HAS NO STAMP, AND IT MUST READ AS "WHEN THE BLOCK BEGAN": stamping today would restart
  // every runner's race-pace build on the first launch after the update.
  const profile: Record<string, unknown> = { recentTimeS: 1500, twoKmS: 0 };
  const { save } = saver(profile, "2026-12-01");
  const asOf = lift<(pf: unknown) => string>(["fitnessAsOfFor", "fitSigOf"], "fitnessAsOfFor", { todayIso: () => "2026-12-01" });
  assert.equal(asOf(profile), "", "an unstamped profile reads as measured today");
  save();
  assert.equal(profile.fitAt, "", "the first save stamped a profile from before as measured today");
  assert.equal(asOf(profile), "");
  // A retest: the anchor changes, the plan is rebuilt BEFORE the save (recompute runs first on every re-anchor path),
  // so the change must already read as today's…
  profile.recentTimeS = 1440;
  assert.equal(asOf(profile), "2026-12-01", "a new fitness not yet saved does not read as measured today");
  // …and the save stamps it, so it is still that day tomorrow.
  save();
  assert.equal(profile.fitAt, "2026-12-01");
  const tomorrow = lift<(pf: unknown) => string>(["fitnessAsOfFor", "fitSigOf"], "fitnessAsOfFor", { todayIso: () => "2026-12-02" });
  assert.equal(tomorrow(profile), "2026-12-01", "the stamp moved with the clock");
  // A 2 km trial is fitness too (applyProfile takes the faster of the two).
  profile.twoKmS = 540;
  assert.equal(tomorrow(profile), "2026-12-02");
  // Anything else is not: an edit of the long-run day keeps the date.
  const { save: save2 } = saver(profile, "2026-12-03");
  save2();
  profile.longRunDay = 5;
  save2();
  assert.equal(profile.fitAt, "2026-12-03");
});

test("BLOCKER: applyProfile hands the engine the fitness date, and only when there is one", () => {
  const got: Array<Record<string, unknown>> = [];
  const STOP = new Error("stop");
  const RC = {
    ageAnswer, availableDaysOf, classifyRunner: () => ({ tier: 3 }),
    riegelPredict: (d1: number, t1: number, d2: number) => t1 * Math.pow(d2 / d1, 1.06),
    buildPlanSummary: (_a: unknown, _g: unknown, opts: Record<string, unknown>) => { got.push(opts); throw STOP; },
    generatePlan: () => { throw STOP; },
  };
  const applyProfile = lift<(pf: unknown) => unknown>(["applyProfile", "fitnessAsOfFor", "fitSigOf", "planStartIso", "blockStartIso"], "applyProfile", {
    RC, trainingYearsFor: () => 3, resolvedStatus: () => "regular", experienceFor: () => "recreational",
    typeCeilingFor: () => 4, returnKind: () => null, strengthPrefsOf: () => null, progActive: () => false,
    todayIso: () => "2026-12-01", Math,
  });
  const base = { daysPerWeek: 4, recentTimeS: 1440, twoKmS: 0, strength: true, status: "regular", longRunDay: 6, volKm: 0,
    goalDist: "10k", targetS: 2700, raceDate: "2027-03-07", startDateIso: "2026-11-02" };
  const run = (pf: Record<string, unknown>) => { try { applyProfile(pf); } catch (e) { if (e !== STOP) throw e; } return got.at(-1)!; };
  assert.ok(!("fitnessAsOfIso" in run({ ...base })), "an unstamped profile sent a fitness date");
  const sig = JSON.stringify([1440, 0]);
  assert.equal(run({ ...base, fitSig: sig, fitAt: "2026-11-23" }).fitnessAsOfIso, "2026-11-23");
  assert.equal(run({ ...base, fitSig: sig, fitAt: "" }).fitnessAsOfIso, undefined, "a block-start stamp sent a date");
  assert.equal(run({ ...base, fitSig: sig, fitAt: "2026-11-23", recentTimeS: 1400 }).fitnessAsOfIso, "2026-12-01",
    "a fitness changed since the last save is not read as measured today");
});

test("BLOCKER: the stamp survives everything that replaces the profile whole — an edit, a stored plan's Undo", () => {
  // ⚠️ draftFromForm replaces the profile whole: dropped there, an edit of the long-run day would read as "never
  // stamped" and restart a runner's race-pace build from their block's first week.
  const draft = nocomment(fnOf("draftFromForm"));
  assert.match(draft, /fitSig: profile\.fitSig, fitAt: profile\.fitAt,/, "a profile edit drops the fitness date");
  const snap = nocomment(fnOf("adoptSnapshot")), restore = nocomment(fnOf("adoptRestore"));
  assert.match(snap, /fitAt: profile\.fitAt, fitSig: profile\.fitSig,/, "starting a stored plan cannot put the fitness date back on Undo");
  assert.match(restore, /profile\.fitAt = snap\.fitAt; profile\.fitSig = snap\.fitSig;/, "Undo does not put the fitness date back");
  // And the app's save is the ONE place it is written (Undo's restore puts back a value saveProfileStore wrote).
  const save = fnOf("saveProfileStore");
  const writers = PAGE.split("\n").filter((l) => /profile\.fitAt\s*=[^=]/.test(l) && !/snap\.fitAt/.test(l));
  assert.ok(writers.length >= 1 && writers.every((l) => save.includes(l.trim())),
    "the fitness date is written outside saveProfileStore: " + writers.join(" | "));
});

test("and the engine builds from it: the same runner, re-tested in week 10, starts week 10 at their new fitness", () => {
  // The reachability end of it: the date the app sends changes the plan the engine builds.
  const a = { daysPerWeek: 5, recent: { distanceMeters: 5000, timeSeconds: 1500 }, experience: "recreational" as const, includeStrength: false };
  const g = { distance: "half" as const, targetTimeSeconds: 6300, raceDateIso: "2027-03-07", startDateIso: "2026-11-02" };
  const early = generatePlan(a, g), late = generatePlan(a, g, { fitnessAsOfIso: "2027-01-04" });
  assert.notDeepEqual(early.weeks, late.weeks, "the fitness date changed nothing");
  // The goal itself, and the race pace of every week from four out, are the same either way.
  assert.deepEqual(early.paces.goalRace, late.paces.goalRace);
  const bands = (p: typeof early) => p.weeks.slice(-4).flatMap((w) => w.sessions.filter((s) => s.type === "race-specific")
    .map((s) => s.steps!.find((st) => st.kind === "rep" && st.targetPaceSecPerKm)?.targetPaceSecPerKm));
  assert.ok(bands(early).length > 0);
  assert.deepEqual(bands(early), bands(late));
  for (const b of bands(late)) assert.deepEqual(b, late.paces.goalRace);
});
