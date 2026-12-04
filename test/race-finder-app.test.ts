import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { searchRaces, raceFlag, raceCountryName, racePlanName, RACE_DIST_LABEL } from "../src/plan/races.ts";
import { RACE_DIRECTORY } from "../src/plan/race-directory.ts";
import { saturdaysFrom, mentionsParkrun, parkrunName, parkrunPlaceTyped, searchParkruns } from "../src/plan/parkruns.ts";
import { PARKRUN_DIRECTORY } from "../src/plan/parkrun-directory.ts";

/**
 * FIND YOUR RACE, ON SCREEN (owner, 2026-12-01): "when it asks if they're training for a race, I want the app to pull up a
 * list of all the races from a source and for the user to be able to search for their race … This is what the training
 * plan will then be called." The finder in the goal card (wizard and plan form), the chosen race carried to the profile,
 * and the plan named after it.
 */
const PAGE = readFileSync(new URL("../web/app.html", import.meta.url), "utf8");
const SRC = (() => {
  const at = PAGE.indexOf("function raceFinderHtml(");
  assert.ok(at > 0, "raceFinderHtml is not in the build — run node web/app.ts");
  return PAGE.slice(PAGE.lastIndexOf("<script>", at) + 8, PAGE.indexOf("</script>", at));
})();
function fn(name: string): string {
  const at = SRC.indexOf("function " + name + "(");
  assert.ok(at >= 0, "no function " + name);
  let d = 0;
  for (let i = SRC.indexOf("{", at); i < SRC.length; i++) {
    if (SRC[i] === "{") d++;
    else if (SRC[i] === "}" && --d === 0) return SRC.slice(at, i + 1);
  }
  throw new Error("unbalanced " + name);
}
const konst = (name: string) => {
  const m = new RegExp("const " + name + " = [^\\n]*;").exec(SRC);
  assert.ok(m, "no const " + name);
  return m![0];
};
const nocomment = (s: string) => s.replace(/^\s*\/\*[\s\S]*?\*\//gm, " ").replace(/(^|[^:'"\\])\/\/[^\n]*/g, "$1 ");
// R4: and what the list asks to offer a parkrun.
const RC = { searchRaces, raceFlag, raceCountryName, racePlanName, RACE_DIST_LABEL, RACE_DIRECTORY,
  saturdaysFrom, mentionsParkrun, parkrunName, parkrunPlaceTyped, searchParkruns, PARKRUN_DIRECTORY };
const ICON = { search: "<svg></svg>", chevDown: "<svg></svg>" };

function finder(today = "2026-12-01") {
  return new Function("RC", "ICON", "todayIso",
    konst("MONTHS") + "\n" + konst("RACE_BADGE") + "\n" + konst("RACE_CHIP") + "\n" + konst("RACE_POPULAR_FIRST") + "\n" + konst("RACE_FINDER") + "\n" +
    ["esc", "raceEventOf", "raceDateLabel", "racePlaceLabel", "raceRowInner", "raceFromIso", "raceRowsHtml", "raceResultsHtml", "raceFinderHtml",
      "parkrunSats", "parkrunRowsFor", "parkrunRowHtml", "bRaceEasySats"].map(fn).join("\n") +
    "\nreturn { RACE_FINDER, raceEventOf, raceResultsHtml, raceFinderHtml, raceDateLabel };")(RC, ICON, () => today);
}

test("searching: real races from the directory, soonest first, only the distances this runner may choose", () => {
  const F = finder();
  const html = F.raceResultsHtml("hartlepool", "", ["5k", "10k", "half", "marathon"]);
  assert.match(html, /Hartlepool Half Marathon/, "the owner's own race is not found");
  assert.match(html, /Sun 23 May 2027 · Half Marathon/, "the race's date and distance are not on its row");
  assert.match(html, /data-rfpick="hartlepool-half-marathon-half-2027-05-23"/, "the row cannot be picked");
  // Every pick id on screen is a race in the directory (a row that picks nothing is the app's most repeated defect).
  const ids = new Set(RACE_DIRECTORY.map((r) => r.id));
  for (const m of F.raceResultsHtml("london", "", ["5k", "10k", "half", "marathon"]).matchAll(/data-rfpick="([^"]+)"/g))
    assert.ok(ids.has(m[1]!), m[1] + " is offered but is not in the directory");
  // A runner whose level or age stops at 10K is never shown a half or a marathon.
  const short = F.raceResultsHtml("london", "", ["5k", "10k"]);
  assert.ok(!/Half Marathon<\/span>|· Marathon</.test(short), "a half or a marathon was offered to a runner who cannot choose one");
  // ⚠️ RESTATED FOR R2 (2026-12-03, the owner: "popular races first, then a search bar"). Nothing typed used to ASK
  // ("Type your race’s name…") and show nothing; it now shows the popular races, each one a row that can be picked. What
  // the list holds, for every runner and on every date, is held in test/race-page.test.ts.
  const empty = F.raceResultsHtml("", "", ["half"]);
  assert.match(empty, /<div class="rf-h">Popular races<\/div>/, "nothing typed does not show the popular races");
  assert.ok((empty.match(/data-rfpick="/g) || []).length >= 1 && !/Type your race/.test(empty), "nothing typed still shows an empty list");
  assert.match(F.raceResultsHtml("zzzz", "", ["half"]), /No race in our list matches/, "no match does not say so");
});

test("a chosen race stands in for the distance and date, and names the plan", () => {
  const F = finder();
  const ev = { id: "hartlepool-half-marathon-half-2027-05-23", name: "Hartlepool Half Marathon", dist: "half", date: "2027-05-23",
    city: "Hartlepool", region: "North East", country: "GB" };
  const chosen = F.raceFinderHtml({ raceEvent: JSON.stringify(ev) }, ["5k", "10k", "half", "marathon"]);
  assert.match(chosen, /Your plan will be called <b>Hartlepool Half Marathon Plan<\/b>/, "the plan's name is not shown");
  assert.match(chosen, /data-rfchange>Change race</, "a chosen race cannot be changed");
  assert.match(chosen, /id="s_raceevent" value="\{&quot;id&quot;/, "the choice is not carried in the hidden field");
  const none = F.raceFinderHtml({ raceEvent: "" }, ["half"]);
  assert.match(none, /id="rfQ" type="search"/, "there is no search box");
  assert.match(none, /id="s_raceevent" value=""/);
  assert.equal(F.raceEventOf("{not json"), null, "a broken value was taken as a race");
  assert.equal(F.raceEventOf(JSON.stringify({ name: "X", dist: "half", date: "soon" })), null, "a race with no real date was accepted");
});

test("wired: the screens draw the finder, the profile keeps the race only while it is still the goal, and the plan is named after it", () => {
  const code = nocomment(SRC);
  // The goal card itself stays the plain builder: the finder is slotted in at its placeholder by the screens.
  // (R2: the race-or-no-race question left the card for a page of its own, so the placeholder now opens the card.)
  assert.match(nocomment(fn("goalCardInner")), /let h = '<!--rf-->' \+/, "the goal card has no place for the finder");
  // R2: and plan setup's own race page draws the same finder, as a page.
  assert.match(code, /'<div id="raceBody" class="wz-fields">' \+ raceFinderHtml\(\{ raceEvent: wizRaceChosen\(\), page: true \}, raceFinderDists\(\)\)/,
    "plan setup's race page does not draw the finder");
  for (const caller of [/const secGoal = goalCardWithFinder\(/, /gb\.innerHTML = goalCardWithFinder\(st, cur\)/,
    /'<div id="goalBody" class="wz-fields">' \+ goalCardWithFinder\(/])
    assert.match(code, caller, "a screen draws the goal card without the finder: " + caller);
  assert.ok(!/goalCardInner\(/.test(code.replace(/function goalCardInner\(/, "").replace(/const html = goalCardInner\(status, cur\);/, "")),
    "something still draws the goal card without its finder");
  const wrap = nocomment(fn("goalCardWithFinder"));
  assert.match(wrap, /ev\.dist === dist && ev\.date === cur\.date/, "a race is shown as chosen after its distance or date changed");
  assert.match(wrap, /split\('class="q rf-field'\)\.join\('class="q rf-hide rf-field'\)/, "the chosen race does not stand in for the fields it sets");
  // Saved: only while the goal is still that race.
  assert.match(nocomment(fn("draftFromForm")), /raceEvent: raceEventFor\(noRace, goalDist, raceDate\)/, "the form never saves the race");
  // A target set for another distance does not survive picking a race at a different one (seen: a half's time on a marathon).
  assert.match(nocomment(fn("racePick")), /if \(before !== e\.dist\) \{ const tg = \$\("s_target"\); if \(tg\) tg\.value = "";/,
    "picking a race at another distance keeps the old distance's target time");
  const follow = new Function("wizFieldVal", "draft", fn("wizGoalTarget") + "\nreturn wizGoalTarget;");
  assert.equal(follow(() => "1:57:18", { __tgtAuto: "1:57:18" })(), "", "an untouched target wheel does not follow the distance");
  assert.equal(follow(() => "1:49:00", { __tgtAuto: "1:57:18" })(), "1:49:00", "a target the runner scrolled to was dropped");
  const keep = new Function("wizFieldVal", fn("raceEventOf") + "\n" + fn("raceEventFor") + "\nreturn raceEventFor;");
  const ev = JSON.stringify({ name: "Hartlepool Half Marathon", dist: "half", date: "2027-05-23" });
  assert.ok(keep(() => ev)(false, "half", "2027-05-23"), "the race chosen for this goal was dropped");
  assert.equal(keep(() => ev)(false, "half", "2027-06-06"), null, "a race was kept after the date was changed");
  assert.equal(keep(() => ev)(false, "10k", "2027-05-23"), null, "a race was kept after the distance was changed");
  assert.equal(keep(() => ev)(true, "half", "2027-05-23"), null, "a plan with no race kept a race");
  // A stored plan keeps its race, and every name for a plan comes from it.
  assert.match(code, /const PLAN_PROF_FIELDS = \[[^\]]*"raceEvent"/, "a stored plan forgets its race");
  assert.match(nocomment(fn("planName")), /RC\.racePlanName\(ev\.name\)/, "the plan is not named after its race");
  assert.match(nocomment(fn("planHeadHtml")), /RC\.racePlanName\(ev\.name\)/, "the Plan screen does not show the race's plan name");
  // Typing repaints the list only, and the listeners are added once.
  const wire = nocomment(fn("wireRaceFinder"));
  assert.match(wire, /if \(RACE_FINDER_WIRED\) return;/, "the finder's listeners stack a copy per render");
  assert.match(wire, /list\.innerHTML = raceResultsHtml\(/, "typing does not repaint the results");
  assert.ok(!/render\(\)/.test(wire.slice(wire.indexOf('addEventListener("input"'), wire.indexOf('addEventListener("click"'))),
    "typing re-renders the screen, which rebuilds the field under the finger");
  assert.match(nocomment(fn("wire")), /wireRaceFinder\(\)/, "nothing wires the finder");
});
