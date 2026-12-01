import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

/**
 * THE TIME WHEEL (owner, 2026-12-01): "for any screens where we are asking the user to input a predicted time, I want
 * it to be as a scrollable window" — with Runna's H : M : S wheels as the picture.
 *
 * Driven where it can be (the parser, the formatter, the markup), structural where only the source can say it (which
 * fields use it, and that something wires it).
 */
const PAGE = readFileSync(new URL("../web/app.html", import.meta.url), "utf8");
const SRC = (() => {
  const at = PAGE.indexOf("function timeWheelHtml(");
  assert.ok(at > 0, "timeWheelHtml is not in the build — run node web/app.ts");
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
const nocomment = (s: string) => s.replace(/^\s*\/\*[\s\S]*?\*\//gm, " ").replace(/(^|[^:'"\\])\/\/[^\n]*/g, "$1 ");
const TW = new Function((/const TW_KINDS = \{[\s\S]*?\n\};/.exec(SRC) || [""])[0] + "\n" +
  ["esc", "twParse", "twFormat", "twSayHtml", "timeWheelHtml"].map(fn).join("\n") +
  "\nreturn { TW_KINDS, twParse, twFormat, twSayHtml, timeWheelHtml };")() as any;

test("a typed time reads back the way the old boxes wrote it, and nothing at all is no time", () => {
  assert.deepEqual(TW.twParse("25:00", "race"), { h: 0, m: 25, s: 0 });
  assert.deepEqual(TW.twParse("1:55:00", "race"), { h: 1, m: 55, s: 0 });
  assert.deepEqual(TW.twParse("75:30", "race"), { h: 1, m: 15, s: 30 }, "minutes past the hour roll into hours");
  assert.deepEqual(TW.twParse("6:30", "pace"), { m: 6, s: 30 });
  assert.equal(TW.twParse("", "race"), null);
  assert.equal(TW.twParse("25:75", "race"), null, "75 seconds is not a time");
  assert.equal(TW.twParse("abc", "race"), null);
  assert.equal(TW.twFormat({ h: 0, m: 25, s: 0 }, "race"), "25:00");
  assert.equal(TW.twFormat({ h: 1, m: 5, s: 9 }, "race"), "1:05:09");
  assert.equal(TW.twFormat({ m: 6, s: 5 }, "pace"), "6:05");
  // ⚠️ A WHEEL AT NOTHING IS BLANK, so a required step still asks rather than accepting 0:00 as a time.
  assert.equal(TW.twFormat({ h: 0, m: 0, s: 0 }, "race"), "");
  // And what it writes is exactly what every validator in the form accepts (m:ss or h:mm:ss).
  const mmss = (s: string) => /^\d{1,2}:[0-5]\d$/.test(s) || /^\d{1,2}:[0-5]\d:[0-5]\d$/.test(s);
  for (const t of ["25:00", "1:55:00", "4:05:00", "52:00", "8:00", "6:30", "59:59", "9:59:59"]) {
    const kind = /^\d:\d\d$/.test(t) && Number(t.split(":")[0]) < 10 ? "pace" : "race";
    const back = TW.twFormat(TW.twParse(t, kind), kind);
    assert.ok(mmss(back), t + " came back as " + back + ", which the form would refuse");
  }
});

test("the markup: a hidden field under its old id, a column per part with its value, and a blank optional wheel", () => {
  const req = TW.timeWheelHtml("s_rectime", "", { kind: "race", start: "25:00", say: "I can run a 5K in {t}", label: "Your 5K time" });
  assert.match(req, /<input type="hidden" id="s_rectime" value="25:00">/, "a required wheel does not start on its example");
  assert.match(req, /I can run a 5K in <b class="num">25:00<\/b>/, "the sentence does not say the time in words");
  assert.equal((req.match(/role="spinbutton"/g) || []).length, 3, "a race time is not three wheels");
  assert.match(req, /data-twp="m"[^>]*aria-valuenow="25"/, "the minutes wheel does not stand at 25");
  assert.match(req, /class="tw-i on" data-n="25"/, "the chosen row is not marked");
  const opt = TW.timeWheelHtml("s_ambtime", "", { kind: "race", start: "24:59", optional: true, add: "Add a dream time" });
  assert.match(opt, /class="tw tw-blank"/, "an optional wheel with no answer is not blank");
  assert.match(opt, /<input type="hidden" id="s_ambtime" value="">/, "an optional answer the runner never gave was filled in");
  assert.match(opt, /data-twadd>Add a dream time</, "a blank optional wheel has no way to add a time");
  const pace = TW.timeWheelHtml("s_easypace", "6:30", { kind: "pace", optional: true });
  assert.equal((pace.match(/role="spinbutton"/g) || []).length, 2, "a pace is not two wheels");
  assert.match(pace, /value="6:30"/);
  // The text is escaped: a label can never break the markup.
  assert.ok(!/<x>/.test(TW.timeWheelHtml("s_x", "", { label: "<x>", say: "<x> {t}" })), "the label or sentence was not escaped");
});

test("every time the runner gives — race times, target, dream, pace, 2 km — is a wheel, and none is a text box", () => {
  const ids = ["s_rectime", "s_target", "s_ambtime", "s_easypace", "s_2km"];
  const code = nocomment(SRC);
  for (const id of ids) {
    assert.ok(new RegExp('timeWheelHtml\\("' + id + '"').test(code), id + " is not drawn as a time wheel");
    assert.ok(!new RegExp('<input[^>]*id="' + id + '"').test(code), id + " is still a typed text box somewhere");
  }
  // Wired: every render wires the wheels it drew (wire() runs after each one), and the "Use this time" button moves them.
  assert.match(nocomment(fn("wire")), /bindTimeWheels\(document\)/, "nothing wires the wheels after a render");
  assert.match(nocomment(fn("wireWizUseTarget")), /timeWheelSet\("s_target", b\.dataset\.t\)/,
    "'Use this time instead' sets the field without moving the wheels");
  // The wheel fires input and change on its field, which is what the repaint listeners and the form listen for.
  const bind = nocomment(fn("bindTimeWheels"));
  assert.match(bind, /dispatchEvent\(new Event\("input", \{ bubbles: true \}\)\)/, "a scrolled time is not announced as input");
  assert.match(bind, /dispatchEvent\(new Event\("change", \{ bubbles: true \}\)\)/, "a scrolled time is not announced as a change");
  // A wheel built hidden is placed when it is shown, not left at zero (the callout shown only for one status).
  assert.match(bind, /new ResizeObserver\(show\)/, "a wheel built hidden is never placed when it appears");
  // Placing the wheels is not an answer: programmatic scrolls inside the quiet window only move the highlight.
  assert.match(bind, /if \(performance\.now\(\) < quietUntil\) return;/, "placing the wheels commits a value of its own");
  // The old typed helper leaves a wheel's hidden field alone.
  assert.match(nocomment(fn("bindTimeInput")), /el\.type === "hidden"\) return;/, "the digit formatter still binds to a wheel's field");
});

test("an untouched fitness wheel follows the distance; a time the runner chose stays", () => {
  const draft: any = {};
  const vals: Record<string, string> = {};
  const f = new Function("draft", "wizFieldVal", (/const WIZ_REC_EG = \{[^\n]*\};/.exec(SRC) || [""])[0] + "\n" + fn("wizRecTimeVal") +
    "\nreturn wizRecTimeVal;")(draft, (id: string) => vals[id] || "");
  assert.equal(f("5k"), "25:00");
  vals.s_rectime = "25:00";
  draft.__f = { s_rectime: "25:00" };
  assert.equal(f("half"), "1:55:00", "the 5K example stood as a half marathon time");
  // ⚠️ restoreSetupFields puts draft.__f back after every render: the captured example must move with the field.
  assert.equal(draft.__f.s_rectime, "1:55:00", "the captured 5K example would be restored over the half's after the render");
  vals.s_rectime = "1:48:30";
  assert.equal(f("marathon"), "1:48:30", "a time the runner scrolled to was replaced");
});
