// The plan setup wizard, redesigned (owner-approved 2026-11-29, after TestFlight testers said a new runner could not tell
// what to do). Every step says why it asks, helps the runner choose, and says what the answer means for the plan; the app
// SUGGESTS a starting level and the runner picks; a long-term "big goal" is kept and offered again, and never changes a plan.
//
// Lifted from the BUILT page over the real engine (RC), as the other wizard guards are: a probe that supplies its own
// dependency measures an easier program.
import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import * as RC from "../web/entry.ts";

const html = readFileSync(fileURLToPath(new URL("../web/app.html", import.meta.url)), "utf8");
const at0 = html.indexOf("function wizStepIds(");
assert.ok(at0 >= 0, "wizStepIds is not in the build — run node web/app.ts");
const SRC = html.slice(html.lastIndexOf("<script>", at0) + 8, html.indexOf("</script>", at0));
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
function constDecl(name: string): string {
  const at = SRC.indexOf("\nconst " + name + " = ");
  assert.ok(at >= 0, "no const " + name + " in the build");
  return SRC.slice(at, SRC.indexOf(";\n", at) + 1);
}
/** A sandbox holding the named functions and consts, with `profile`, `draft` and `state` as the page has them. */
function box(fns: string[], consts: string[], extra: Record<string, unknown> = {}, prelude = "") {
  const env: Record<string, unknown> = { RC, $: () => null, todayIso: () => "2026-11-30", esc: (x: unknown) => String(x), ...extra };
  const body = "let profile = { personalized: false, goalDist: 'half', raceDate: '2027-07-01' }, draft = {}, state = { screen: 'wizard' };\n" +
    prelude + consts.map(constDecl).join("\n") + "\n" + fns.map(fnBody).join("\n") + "\n" +
    "return { " + fns.join(", ") + ", get draft() { return draft; }, set draft(v) { draft = v; }, set profile(v) { profile = v; } };";
  const names = Object.keys(env);
  return new Function(...names, body)(...names.map((n) => env[n]));
}

test("every step belongs to a named chapter, and the bar draws one segment per chapter", () => {
  const ids = new Set<string>();
  // ⚠️ RESTATED FOR R2 (2026-12-03). The step list now asks the goal's two questions — is "What is this plan for?" asked
  // (an adult), and is the plan for a race — so the harness answers them for the three plans there are: an adult's race,
  // an adult's plan with no race, and a 12–17 runner's (never asked, always a race). Every id any of them shows is held.
  const KINDS = [{ asked: true, noRace: false }, { asked: true, noRace: true }, { asked: false, noRace: false }];
  const mk = (st: string, cr: string, k = KINDS[0]!): string[] => new Function("S", "C", "K",
    "let profile = { personalized: false }; let draft = { status: S, canrun: C };" +
    "function isBeginnerStatus(x) { return x === 'new' || x === 'building'; }" +
    "function goalKindAsked() { return K.asked; } function goalNoRaceNow() { return K.noRace; }" + fnBody("wizStepIds") + "; return wizStepIds();")(st, cr, k);
  for (const st of ["", "new", "building", "regular", "competitive"]) for (const cr of ["", "no", "20", "30"]) for (const k of KINDS) mk(st, cr, k).forEach((i) => ids.add(i));
  for (const id of ["aim", "race"]) assert.ok(ids.has(id), "the sweep never reached the " + id + " step");
  const chapterOf = new Function(constDecl("WIZ_STEP_CHAPTER") + "; return WIZ_STEP_CHAPTER;")() as Record<string, number>;
  const chapters = new Function(constDecl("WIZ_CHAPTERS") + "; return WIZ_CHAPTERS;")() as string[];
  for (const id of ids) assert.ok(chapterOf[id] != null && chapters[chapterOf[id]!], "step " + id + " has no chapter");
  // The chapters run in order through the steps (no chapter comes back after a later one).
  const order = mk("regular", "30").map((i) => chapterOf[i]!);
  for (let k = 1; k < order.length; k++) assert.ok(order[k]! >= order[k - 1]!, "the chapter bar goes backwards: " + order.join(","));
  const bar = box(["wizChapterBar"], ["WIZ_CHAPTERS"]).wizChapterBar(2) as string;
  assert.equal((bar.match(/wz-chap-seg/g) || []).length, chapters.length);
  assert.match(bar, /aria-valuetext="Part 3 of 6: Your running"/);
});

test("every question step says WHY it asks, and every answer card says who it is for", () => {
  const body = decomment(fnBody("wizBody"));
  const branch = (id: string, next: string) => body.slice(body.indexOf('if (id === "' + id + '")'), body.indexOf('if (id === "' + next + '")'));
  // ⚠️ RESTATED FOR R2 (2026-12-03): the goal page became three — "aim" (What is this plan for?), "race" (Find your race)
  // and "goal" — so each pair ends at the NEXT branch. Left as dream→goal, the dream step's slice would have swallowed the
  // two new pages, and their "Why we ask" would have answered for a dream step that had lost its own.
  const steps: Array<[string, string]> = [["safety", "you"], ["today", "lately"], ["lately", "level"], ["fitness", "dream"], ["dream", "aim"], ["aim", "race"], ["race", "goal"], ["goal", "plan"], ["plan", "strength"], ["strength", "schedule"]];
  for (const [id, next] of steps) {
    assert.ok(body.indexOf('if (id === "' + id + '")') >= 0 && body.indexOf('if (id === "' + next + '")') > body.indexOf('if (id === "' + id + '")'), "the " + id + " branch is not followed by " + next);
    assert.match(branch(id, next), /wzWhy\(|class="wz-why"><b>Why we ask:/, "the " + id + " step does not say why it asks");
  }
  // "What is this plan for?" is two cards, each saying who it is for.
  assert.equal((branch("aim", "race").match(/"Pick this if /g) || []).length, 2, "the aim page's two cards do not each say who they are for");
  // The running question's three cards and the level cards each carry a "Pick this if…" line.
  assert.equal((branch("today", "lately").match(/"Pick this if /g) || []).length, 3);
  const picks = new Function(constDecl("WIZ_LEVEL_PICK") + "; return WIZ_LEVEL_PICK;")() as Record<string, string>;
  const levels = new Function(constDecl("STATUS_OPTS") + "; return STATUS_OPTS;")() as string[][];
  for (const [id] of levels) assert.match(picks[id!] ?? "", /^Pick this if /, "the " + id + " card does not say who it is for");
});

test("the level cards' 'What this means' are the engine's own rules: goals, time and the walk-run week", () => {
  const w = box(["wizLevelMeans", "goalsForAge", "currentAgeAnswer"], ["GOAL_BY_STATUS", "WIZ_DIST_NAME", "WIZ_UPTO"]);
  const G = new Function(constDecl("GOAL_BY_STATUS") + "; return GOAL_BY_STATUS;")() as Record<string, { dists: string[]; time: unknown }>;
  const UPTO: Record<string, string> = { "5k": "5K", "10k": "10K", half: "a half marathon", marathon: "a marathon" };
  for (const st of Object.keys(G)) {
    const t = w.wizLevelMeans(st) as string;
    const top = G[st]!.dists[G[st]!.dists.length - 1]!;
    assert.ok(t.includes("Goals up to " + UPTO[top]), st + " does not name the furthest goal its level offers: " + t);
    if (G[st]!.time === true) assert.match(t, /with a target time/, st);
    else if (G[st]!.time === "optional") assert.match(t, /a target time is optional/, st);
    else assert.match(t, /no target time/, st);
  }
  // "Walk–run, three times a week": the engine schedules three runs a week on the walk-run track, whatever is asked.
  assert.match(w.wizLevelMeans("new"), /three times a week/);
  for (const d of [3, 4, 5]) assert.equal(RC.runningDaysFor({ runWalk: true, experience: "beginner", daysPerWeek: d } as never), 3);
  // Competitive carries the engine's own note for its top tier, word for word.
  assert.equal(RC.classifyRunner({ runsPerWeek: 7, yearsRunning: 3, weeklyVolumeKm: 100 }).note, RC.TOP_TIER_NOTE);
  assert.ok((w.wizLevelMeans("competitive") as string).includes(RC.TOP_TIER_NOTE));
});

test("BLOCKER: a 12–17 runner is never offered a big goal past their age's limit, nor a plan with no race", () => {
  const fns = ["wizBody", "wzWhy", "wzOpts", "wzMeans", "wzSec", "wzSub", "seg", "goalsForAge", "currentAgeAnswer", "wizFieldVal"];
  for (const age of [12, 13, 14, 15, 16, 17, 30]) {
    const w = box(fns, ["WIZ_AMB", "WIZ_DIST_BTN"], { wizDreamMeans: () => "" });
    w.draft = { __f: { s_age: String(age) } };
    const out = w.wizBody("dream", {}, "regular") as string;
    const offered = [...out.matchAll(/data-set="amb"[\s\S]*?<\/div>/g)][0]![0].match(/data-v="([^"]+)"/g)!.map((m) => m.slice(8, -1));
    const allowed = RC.youthGoalsFrom(["5k", "10k", "half", "marathon"], age);
    for (const k of offered) {
      if (["5k", "10k", "half", "marathon"].includes(k)) assert.ok(allowed.includes(k as never), age + " is offered " + k);
    }
    if (RC.youthLimitsFor(age)) assert.ok(!offered.includes("fit"), age + " is offered a plan with no race");
    else assert.ok(offered.includes("fit") && offered.includes("marathon"), "an adult lost a choice");
  }
});

test("BLOCKER: the big goal and the running answers never reach the plan builder", () => {
  // applyProfile reads named fields; neither key may be one of them, nor anything it calls.
  const ap = decomment(fnBody("applyProfile"));
  assert.doesNotMatch(ap, /ambition|intake/, "applyProfile reads the big goal or the running answers");
  // Every function that reads profile.ambition / pf.ambition is a display or a wizard function — derived, not listed by hand.
  const readers = [...SRC.matchAll(/\nfunction (\w+)\(/g)].map((m) => m[1]!).filter((n) => /\.ambition\b/.test(decomment(fnBody(n))));
  for (const r of readers) assert.match(r, /^(wiz|seedSetupDraft$|draftFromForm$|handoverCard$|ambitionLabel$)/, r + " reads the big goal");
  assert.ok(readers.includes("handoverCard"), "the big goal is no longer offered again after race day");
});

test("the summary's first week counts each session's day from its week's MONDAY (a Sunday start was a day out)", () => {
  // Found on screen, 2026-11-29: before adoptPlan snaps the weeks, the first week's startIso is the start day itself, and
  // a Sunday start put Sunday's long run on the following Saturday.
  const w = box(["wizFirstWeekHtml", "weekMondayOf", "isoAdd", "wizDateLabel", "runDateLabelIso"], ["SESSION_LABEL", "MON_SHORT"]);
  const out = { plan: { weeks: [{ startIso: "2026-11-29" }, { startIso: "2026-11-30" }], notes: [] },
    raw: { weeks: [{ sessions: [{ type: "long", title: "61′ long run", dayOfWeek: 6, estimatedDurationSeconds: 3660 }] },
      { sessions: [{ type: "easy", title: "3 km easy run", dayOfWeek: 1, estimatedDurationSeconds: 1200 }, { type: "rest", dayOfWeek: 3 }] }] } };
  const h = w.wizFirstWeekHtml(out, { startDateIso: "2026-11-29" }) as string;
  assert.match(h, /<span class="wz-fw-d">Sun<\/span><span class="wz-fw-t">61′ long run/, "Sunday's long run is not on Sunday");
  assert.match(h, /<span class="wz-fw-d">Tue<\/span><span class="wz-fw-t">3 km easy run/);
  assert.ok(h.indexOf("61′ long run") < h.indexOf("3 km easy run"), "the first week is not in date order");
  // No session in the first seven days: it says when the first sessions are, never an empty list or an invented week.
  const later = { plan: { weeks: [{ startIso: "2027-02-15" }], notes: ["You have ~12 weeks before the structured plan begins (2027-02-15). Use them well."] },
    raw: { weeks: [{ sessions: [{ type: "easy", title: "Easy", dayOfWeek: 1, estimatedDurationSeconds: 1500 }] }] } };
  const h2 = w.wizFirstWeekHtml(later, { startDateIso: "2026-11-29" }) as string;
  assert.match(h2, /first sessions are in the week of/);
  assert.doesNotMatch(h2, /2027-02-15/, "the engine's ISO date leaks into the sentence");
});

test("a race at another distance reaches the engine as its 5 km equivalent, recorded as an estimate", () => {
  const FNS = ["draftFromForm", "raceEventFor", "raceEventOf", "wizFieldVal", "isBeginnerStatus", "goalsForAge", "currentAgeAnswer", "derivedGoalS", "formStartIso",
    "strMinVal", "strLevelVal", "strGoalVal", "kitFromField", "kitToField", "strengthKitOf", "goalNoRaceNow", "isNoRace", "wizAmbitionOf", "wizIntakeOf"];
  const w = box(FNS, ["GOAL_BY_STATUS", "DIST_M", "RACE_LABEL", "STR_DEFAULT_MIN", "STR_DEFAULT_LEVEL", "STR_DEFAULT_GOAL"]);
  w.profile = { personalized: false, goalDist: "half", raceDate: "2027-07-01", strength: true };
  const base = { status: "regular", goalkind: "race", days: "4", strength: "0", fitsrc: "recent", __live: true };
  w.draft = { ...base, recdist: "10k", __f: { s_dist: "half", s_date: "2027-05-16", s_target: "1:52:00", s_rectime: "52:00", s_age: "38" } };
  const pf = w.draftFromForm();
  assert.equal(pf.recentTimeS, Math.round(RC.riegelPredict(10000, 3120, 5000)));
  assert.equal(pf.recentDistM, 5000);
  assert.equal(pf.fitSrc, "predicted", "a converted time is recorded as a real 5 km");
  w.draft = { ...base, recdist: "5k", __f: { s_dist: "half", s_date: "2027-05-16", s_target: "1:52:00", s_rectime: "25:00", s_age: "38" } };
  assert.equal(w.draftFromForm().recentTimeS, 1500);
  // And the big goal and the running answers are kept with the profile, from the wizard's own answers.
  w.draft = { ...base, canrun: "30", runswk: "1-2", years: "3plus", amb: "faster", ambdist: "half", ambwhen: "1y",
    __f: { s_dist: "half", s_date: "2027-05-16", s_target: "1:52:00", s_rectime: "25:00", s_age: "38", s_ambtime: "1:49:59" } };
  const kept = w.draftFromForm();
  assert.deepEqual({ ...kept.ambition, setIso: "" }, { kind: "faster", dist: "half", timeS: 6599, when: "1y", setIso: "" });
  assert.deepEqual({ ...kept.intake, atIso: "" }, { canRun: "30", runs: "1-2", years: "3plus", atIso: "" });
});

test("every new control is wired: the date and target buttons, the answer cards, the live panels", () => {
  const ww = decomment(fnBody("wireWizUseTarget"));
  assert.match(ww, /\$\("wizUseTarget"\)[\s\S]*\.onclick =/);
  assert.match(ww, /\$\("wizUseDate"\)[\s\S]*\.onclick =/);
  const wire = decomment(fnBody("wireWizard"));
  // R8b: "Fine-tune" left the schedule page for Set for you — its Edit button and its long-run select are wired instead.
  for (const s of ["wireWizUseTarget()", "wizGoalInfoPaint", "wizPaceMeansPaint", 'bindTimeInput(amt)', '$("wizTuneEdit")', "tuneEdit.onclick =", '$("s_longmax")']) assert.ok(wire.includes(s), "wireWizard lost " + s);
  // Every answer group the wizard draws is a [data-set] group, which bindSegButtons wires — and in the wizard it redraws the
  // step, so the "What this means" panel follows the tap.
  const seg = decomment(fnBody("bindSegButtons"));
  assert.match(seg, /if \(state\.screen === "wizard"\) \{\s*captureSetupFields\(\); render\(\);/);
  assert.match(decomment(fnBody("wzOpts")), /data-set="' \+ set \+ '"/);
  // A preview leaves the draft as it found it.
  const pv = decomment(fnBody("wizPreviewPf"));
  assert.match(pv, /finally \{ draft\.days = savedDays; WIZ_FIELD_OVERRIDE = savedOv; \}/);
});

test("the suggested next goal opens the goal step, and only when the big goal changed", () => {
  // R2: the suggestion asks whether a race is already chosen (a pick beats it — test/race-page.test.ts drives that), so
  // the real wizRaceChosen and what it reads are lifted with it.
  const w = box(["wizApplyDreamSuggestion", "wizSuggestedGoal", "goalsForAge", "currentAgeAnswer", "goalKindAsked",
    "wizRaceChosen", "raceEventOf", "raceFinderDists", "wizFieldVal"], ["GOAL_BY_STATUS"]);
  w.draft = { status: "new", amb: "half", __f: { s_age: "41" } };
  w.wizApplyDreamSuggestion();
  assert.equal(w.draft.__f.s_dist, "5k", "a walk-run runner dreaming of a half is not started at 5K");
  // The runner then picks 10K and steps back and forward: their choice stands.
  w.draft.__f.s_dist = "10k";
  w.wizApplyDreamSuggestion();
  assert.equal(w.draft.__f.s_dist, "10k", "stepping back and forward overwrote the runner's own choice");
  // "Get fit" suggests a plan with no race, for an adult.
  w.draft = { status: "regular", amb: "fit", __f: { s_age: "30" } };
  w.wizApplyDreamSuggestion();
  assert.equal(w.draft.goalkind, "norace");
});
