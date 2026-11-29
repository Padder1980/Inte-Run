import assert from "node:assert/strict";
import { test } from "node:test";
import { recommendLevel, suggestedRunDays, suggestNextGoal, RUNS_BANDS, YEARS_BANDS } from "../src/athlete/level-recommendation.ts";
import { classifyRunner } from "../src/athlete/classification.ts";

/**
 * The plan-setup wizard's "Where we suggest you start" (owner-approved redesign, 2026-11-29). A SUGGESTION: the runner
 * taps the level they want. These hold the rule to the level cards' own words and to the four worked examples the
 * owner approved (Jo, Sam, Priya, Ella).
 */

test("the four approved worked examples get the level the plan promised", () => {
  // Jo, a complete beginner.
  assert.equal(recommendLevel({ canRun: "no" })!.level, "new");
  // Sam, back from a calf injury after 3+ years of running, 1–2 runs a week now, 15 km.
  const sam = recommendLevel({ canRun: "30", runs: "1-2", years: "3plus", weeklyKm: 15, returning: "injury" })!;
  assert.equal(sam.level, "regular");
  assert.ok(sam.reasons.some((r) => /Rebuild block/.test(r)), "Sam is not told why: the Rebuild block does the gentle start");
  // Priya, elite marathoner: 7+ runs, 3+ years, 110 km.
  const priya = recommendLevel({ canRun: "30", runs: "7", years: "3plus", weeklyKm: 110 })!;
  assert.equal(priya.level, "competitive");
  assert.ok(priya.reasons.some((r) => /110 km/.test(r)));
  // Ella, 15, can run about 20 minutes.
  assert.equal(recommendLevel({ canRun: "20", runs: "1-2", youth: true })!.level, "building");
});

test("nothing is suggested before the first running question is answered", () => {
  assert.equal(recommendLevel({ canRun: "" }), null);
  assert.equal(recommendLevel({ canRun: undefined }), null);
});

test("the rule is the cards' own words: 20 minutes is the habit, 30 minutes and 3+ runs is a regular runner", () => {
  for (const runs of RUNS_BANDS) for (const years of YEARS_BANDS) {
    assert.equal(recommendLevel({ canRun: "no", runs, years, weeklyKm: 200 })!.level, "new", "a runner who can't run 20 minutes is never put past walk-run");
    assert.equal(recommendLevel({ canRun: "20", runs, years, weeklyKm: 200 })!.level, "building");
  }
  assert.equal(recommendLevel({ canRun: "30", runs: "0", years: "3plus" })!.level, "building");
  assert.equal(recommendLevel({ canRun: "30", runs: "1-2", years: "3plus" })!.level, "building");
  assert.equal(recommendLevel({ canRun: "30", runs: "3-4", years: "lt1" })!.level, "regular");
  assert.equal(recommendLevel({ canRun: "30", runs: "5-6", years: "1-3", weeklyKm: 40 })!.level, "regular");
});

test("Competitive is exactly the engine's own Highly trained tier — never a second definition", () => {
  const km = [0, 30, 63, 64, 90, 140];
  for (const runs of RUNS_BANDS) for (const years of YEARS_BANDS) for (const k of km) {
    const rec = recommendLevel({ canRun: "30", runs, years, weeklyKm: k })!;
    const high = { "0": 0, "1-2": 2, "3-4": 4, "5-6": 6, "7": 7 }[runs];
    const yrs = { lt1: 0.5, "1-3": 2, "3plus": 3 }[years];
    const tier4 = k > 0 && classifyRunner({ runsPerWeek: high, yearsRunning: yrs, weeklyVolumeKm: k }).tier >= 4;
    assert.equal(rec.level === "competitive", tier4, runs + "/" + years + "/" + k);
  }
});

test("coming back after a year or more of running suggests Regular runner (decision 5), and only then", () => {
  for (const returning of ["break", "injury"] as const) {
    assert.equal(recommendLevel({ canRun: "30", runs: "0", years: "1-3", returning })!.level, "regular");
    assert.equal(recommendLevel({ canRun: "30", runs: "0", years: "lt1", returning })!.level, "building", "a new runner coming back is not lifted");
    assert.equal(recommendLevel({ canRun: "20", runs: "0", years: "3plus", returning })!.level, "building", "today's ability still decides");
    // Never straight to Competitive after a break, whatever they ran before.
    assert.equal(recommendLevel({ canRun: "30", runs: "7", years: "3plus", weeklyKm: 120, returning })!.level, "regular");
  }
  // A 12–17 runner has no road, so is never promised a Rebuild block.
  const y = recommendLevel({ canRun: "30", runs: "1-2", years: "1-3", returning: "injury", youth: true })!;
  assert.ok(!y.reasons.some((r) => /Rebuild/.test(r)) && y.reasons.some((r) => /starts gently/.test(r)));
});

test("suggested runs a week: at most one more than now, inside the level's choices and a young runner's limit", () => {
  assert.equal(suggestedRunDays("new", "7"), 3);
  assert.equal(suggestedRunDays("building", "1-2"), 3);
  assert.equal(suggestedRunDays("building", "3-4"), 4);
  assert.equal(suggestedRunDays("regular", "0"), 3);
  assert.equal(suggestedRunDays("regular", "1-2"), 3);
  assert.equal(suggestedRunDays("regular", "3-4"), 4);
  assert.equal(suggestedRunDays("regular", "5-6"), 6);
  assert.equal(suggestedRunDays("regular", "7"), 7);
  assert.equal(suggestedRunDays("competitive", "3-4"), 5);
  assert.equal(suggestedRunDays("competitive", "7"), 7);
  // Without an answer: the wizard's old fixed suggestion.
  assert.deepEqual(["new", "building", "regular", "competitive"].map((l) => suggestedRunDays(l as never, "")), [3, 4, 5, 6]);
  // A 13-year-old may run 3 times a week (YOUTH.md).
  assert.equal(suggestedRunDays("regular", "5-6", 3), 3);
});

test("the next goal on the way to a big goal: the goal itself when allowed, else the furthest step below it", () => {
  const all = ["5k", "10k", "half", "marathon"];
  // Jo: a half marathon one day, from walk-run → 5K first.
  assert.deepEqual(suggestNextGoal("half", undefined, "new", ["5k", "10k"], false), { dist: "5k", noRace: false });
  // A habit-builder dreaming of a marathon → the half (the furthest their level offers).
  assert.deepEqual(suggestNextGoal("marathon", undefined, "building", ["5k", "10k", "half"], false), { dist: "half", noRace: false });
  // Sam and Priya: in reach now.
  assert.deepEqual(suggestNextGoal("faster", "half", "regular", all, false), { dist: "half", noRace: false });
  assert.deepEqual(suggestNextGoal("faster", "marathon", "competitive", all, false), { dist: "marathon", noRace: false });
  // A 15-year-old's marathon dream → 10K, the furthest UK Athletics allows at 15.
  assert.deepEqual(suggestNextGoal("marathon", undefined, "building", ["5k", "10k"], true), { dist: "10k", noRace: false });
  // Fitness with no race — never for a 12–17 runner.
  assert.deepEqual(suggestNextGoal("fit", undefined, "regular", all, false), { dist: "10k", noRace: true });
  assert.equal(suggestNextGoal("fit", undefined, "regular", ["5k", "10k"], true), null);
  assert.equal(suggestNextGoal("", undefined, "regular", all, false), null);
  assert.equal(suggestNextGoal("faster", "", "regular", all, false), null);
});
