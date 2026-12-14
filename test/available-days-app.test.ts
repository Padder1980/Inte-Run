import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import * as RC from "../web/entry.ts";

/**
 * R9a IN THE APP — THE PLUMBING, WITH NO SCREEN YET (PLAN.md Track R). `profile.availDays` reaches the engine as
 * `Athlete.availableDays` through applyProfile, and only when the runner has ticked some; the whole-object save
 * (draftFromForm) keeps it; a stored plan started again (adoptProf) sets it or clears it, as noRace; the plan history's
 * fields (PLAN_PROF_FIELDS) carry it. The real functions, lifted out of the built page over the real engine.
 */

const PAGE = fileURLToPath(new URL("../web/app.html", import.meta.url));
const SRC = (() => {
  const html = readFileSync(PAGE, "utf8");
  const marker = html.indexOf("function applyProfile(");
  assert.ok(marker >= 0 && html.includes("RC.availableDaysOf({ availableDays: pf.availDays })"), "R9a is not in the build — run node web/app.ts");
  return html.slice(html.lastIndexOf("<script>", marker) + 8, html.indexOf("</script>", marker));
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
/** Comments out, so a sweep never matches the words of a note. Block comments anchored to the start of a line. */
const decomment = (s: string) => s.replace(/^\s*\/\*[\s\S]*?\*\//gm, " ").replace(/(^|[^:'"\\])\/\/[^\n]*/g, "$1 ");

const ISO = (d: Date) => d.toISOString().slice(0, 10);
const addDays = (iso: string, n: number) => { const d = new Date(iso + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return ISO(d); };
const dowOf = (iso: string) => (new Date(iso + "T00:00:00Z").getUTCDay() + 6) % 7;
const TODAY = ISO(new Date());
const START = addDays(TODAY, -dowOf(TODAY));       // this week's Monday
const RACE = addDays(START, 7 * 15 + 6);           // a Sunday sixteen weeks on

const FNS = ["isoAdd", "applyProfile", "fitnessAsOfFor", "fitSigOf", "planStartIso", "blockStartIso", "holdBeforeStart", "returnKind",
  "weekMondayOf"];
function sandbox() {
  const env: Record<string, unknown> = {
    RC, profile: {}, todayIso: () => TODAY, console: { warn: () => {}, log: () => {} },
    trainingYearsFor: () => 3, resolvedStatus: (p: any) => p.status, typeCeilingFor: () => undefined,
    experienceFor: () => "recreational", strengthPrefsOf: () => null, progActive: () => false,
    localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
  };
  const names = Object.keys(env);
  return new Function(...names, FNS.map(fnBody).join("\n") + "\nreturn {" + FNS.join(",") + "};")(...names.map((n) => env[n]));
}
const PROFILE = { status: "regular", goalDist: "half", targetS: 6300, raceDate: RACE, startDateIso: START, longRunDay: 6,
  recentTimeS: 1500, noRecent: false, twoKmS: 0, daysPerWeek: 4, volKm: 0, strength: true, returning: false, age: 40, bRace: null };

test("BLOCKER: applyProfile hands the ticks to the engine — and only when some are ticked", () => {
  const api = sandbox();
  const none = api.applyProfile({ ...PROFILE });
  assert.equal("availableDays" in none.ath, false, "a profile with no ticks sent availableDays to the engine");
  const all = api.applyProfile({ ...PROFILE, availDays: [0, 1, 2, 3, 4, 5, 6] });
  assert.equal("availableDays" in all.ath, false, "all seven ticked is not 'any day'");
  assert.deepEqual(JSON.stringify(all.raw.weeks), JSON.stringify(none.raw.weeks), "all seven ticked changed the plan");
  // Tue, Thu, Sat, Sun: the plan keeps to them, and the stored order does not matter.
  const ticks = [6, 1, 5, 3];
  const out = api.applyProfile({ ...PROFILE, availDays: ticks });
  assert.deepEqual(out.ath.availableDays, [1, 3, 5, 6]);
  const RUN = new Set(["easy", "long", "recovery", "threshold", "vo2", "strides", "race-specific"]);
  let runs = 0;
  for (const w of out.raw.weeks) for (const s of w.sessions) {
    if (!RUN.has(s.type)) continue;
    runs++;
    const iso = addDays(addDays(w.startDateIso, -dowOf(w.startDateIso)), s.dayOfWeek);
    assert.ok(ticks.includes(dowOf(iso)), `${s.type} on ${iso}, an unticked day`);
  }
  assert.ok(runs > 40, "the plan has too few runs to mean anything");
});

test("BLOCKER: the save keeps the ticks, a stored plan sets or clears them, and the plan history carries them", () => {
  // Read from the build's own code, comments out: a word in a note is not a wire.
  const save = decomment(fnBody("draftFromForm"));
  assert.match(save, /RC\.availableDaysOf\(\{ availableDays: Array\.isArray\(draft\.availDays\) \? draft\.availDays : profile\.availDays \}\)/,
    "the whole-object save no longer carries the stored ticks (a save of any other answer would drop them)");
  const adopt = decomment(fnBody("adoptProf"));
  assert.match(adopt, /if \(storedDays\) profile\.availDays = storedDays; else delete profile\.availDays;/,
    "starting a stored plan no longer sets or clears the ticks");
  const fields = SRC.slice(SRC.indexOf("const PLAN_PROF_FIELDS = "), SRC.indexOf("];", SRC.indexOf("const PLAN_PROF_FIELDS = ")));
  assert.match(decomment(fields), /"availDays"/, "PLAN_PROF_FIELDS does not carry availDays");
  const apply = decomment(fnBody("applyProfile"));
  assert.match(apply, /const availD = RC\.availableDaysOf\(\{ availableDays: pf\.availDays \}\);\s*if \(availD\) ath\.availableDays = availD;/);
});

test("BLOCKER (R9c): a change of days reaches the engine with what the days were, a stored plan starts with none, and no offer adds a day past the ticks", () => {
  const api = sandbox();
  // applyProfile hands the chain on (days null = any day), and only when there is one.
  const none = api.applyProfile({ ...PROFILE, availDays: [1, 3, 5, 6] });
  assert.equal("availableDaysBefore" in none.ath, false, "a plan with no change of days sent a chain");
  // The plan it builds: any day before the first change (M1), Mon/Wed/Fri/Sun until the second (M2), then Tue/Thu/Sat/Sun.
  const whole = api.applyProfile({ ...PROFILE });
  const monOf = (i: number) => { const d = whole.raw.weeks[i].startDateIso; return addDays(d, -dowOf(d)); };
  const M1 = monOf(3), M2 = monOf(8);
  const out = api.applyProfile({ ...PROFILE, availDays: [1, 3, 5, 6], availDaysWas: [{ beforeIso: M1, days: null }, { beforeIso: M2, days: [0, 2, 4, 6] }] });
  assert.deepEqual(out.ath.availableDaysBefore, [{ beforeIso: M1, days: null }, { beforeIso: M2, days: [0, 2, 4, 6] }]);
  const RUN = new Set(["easy", "long", "recovery", "threshold", "vo2", "strides", "race-specific"]);
  let mid = 0, late = 0;
  out.raw.weeks.forEach((w: any, i: number) => {
    const mon = addDays(w.startDateIso, -dowOf(w.startDateIso));
    if (mon < M1) { assert.deepEqual(w, whole.raw.weeks[i], "a week before the first change is not the any-day plan's: " + w.startDateIso); return; }
    const ticks = mon < M2 ? [0, 2, 4, 6] : [1, 3, 5, 6];
    for (const s of w.sessions) { if (!RUN.has(s.type)) continue; mon < M2 ? mid++ : late++; assert.ok(ticks.includes(s.dayOfWeek), `${s.type} on day ${s.dayOfWeek} in the week of ${mon}`); }
  });
  assert.ok(mid >= 12 && late > 30, `too few runs to mean anything (${mid}, ${late})`);
  // The wiring, read from the build with comments out.
  assert.match(decomment(fnBody("adoptProf")), /delete profile\.availDaysWas;/, "starting a stored plan keeps the old plan's changes of days");
  assert.match(decomment(fnBody("draftFromForm")), /availDaysChainAfter\(profile, d\)/, "the save no longer records what the days were");
  const cap = /Math\.min\([^;]*\(RC\.availableDaysOf\(\{ availableDays: profile\.availDays \}\) \|\| \[0, 1, 2, 3, 4, 5, 6\]\)\.length\)/;
  assert.match(decomment(fnBody("addDayEvidence")), cap, "the weekly review may offer a day past the ticks");
  assert.match(decomment(fnBody("roadDayOffer")), cap, "the checkpoint may offer a day past the ticks");
  assert.match(decomment(fnBody("applyAddDay")), /\(RC\.availableDaysOf\(\{ availableDays: profile\.availDays \}\) \|\| \[0, 1, 2, 3, 4, 5, 6\]\)\.length < sug\.to\) return;/, "applyAddDay may add a day past the ticks");
});
