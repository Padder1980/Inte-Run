import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

/**
 * PLAN STICKERS (owner, 2026-12-01): "when a user screenshots their plan page it should give them the option to save
 * stickers to their device so that they can then share them on socials". The page half (the sheet, the stickers, Save)
 * and the native half (the screenshot, Photos) — held to each other by name, because they ship separately: the page over
 * the air, Swift only in a build.
 */
const PAGE = readFileSync(new URL("../web/app.html", import.meta.url), "utf8");
const SRC = (() => {
  const at = PAGE.indexOf("function openStickers(");
  assert.ok(at > 0, "openStickers is not in the build — run node web/app.ts");
  return PAGE.slice(PAGE.lastIndexOf("<script>", at) + 8, PAGE.indexOf("</script>", at));
})();
const SWIFT = readFileSync(new URL("../ios/InteRun/StickerService.swift", import.meta.url), "utf8");
const HOST = readFileSync(new URL("../ios/InteRun/WebHost.swift", import.meta.url), "utf8");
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
const swiftCode = (s: string) => s.split("\n").filter((l) => !/^\s*\/\//.test(l)).join("\n");

test("reachable: the Plan screen's tile and a screenshot of the Plan screen both open the stickers", () => {
  assert.match(nocomment(fn("planActionsHtml")), /tile\("stickers", ICON\.sticker, "Share<br>stickers"\)/, "the Plan screen has no way to the stickers");
  assert.match(nocomment(fn("planAction")), /if \(id === "stickers"\) \{ openStickers\(\); return; \}/, "the tile is wired to nothing");
  assert.match(SRC, /sticker: '<svg viewBox="0 0 24 24"/, "ICON.sticker is not drawn, so the tile would be a blank circle");
  // A screenshot opens them ONLY on the Plan screen, with nothing else open and no run going.
  const shot = nocomment(SRC.slice(SRC.indexOf("window.__interunScreenshot = function"), SRC.indexOf("function planActionsHtml(")));
  assert.match(shot, /state\.tab === "plan" && !state\.support && !!document\.querySelector\("#view \.plan-head"\)/,
    "a screenshot opens stickers on screens other than the plan");
  assert.match(shot, /if \(!onPlan \|\| sheetUp \|\| LIVE\) return;/, "a screenshot opens stickers over a sheet or during a run");
  assert.match(shot, /openStickers\(\)/);
});

test("the sheet: every control wired, the file made before the tap, the estimate only where the engine made one", () => {
  const open = nocomment(fn("openStickers"));
  assert.match(open, /\$\("stkSave"\); if \(save\) save\.onclick = stkSave;/, "Save is not wired");
  assert.match(open, /\$\("stkDone"\); if \(done\) done\.onclick = \(\) => closeSheet\(\);/, "Done is not wired");
  assert.match(open, /querySelectorAll\("\[data-stki\]"\)\.forEach\(\(b\) => \{ b\.onclick =/, "tapping a sticker does not change its style");
  assert.match(open, /k !== "estimate" \|\| f\.est/, "the estimate sticker is offered with no estimate behind it");
  // ⚠️ iOS honours navigator.share only inside the tap: the PNG is encoded when the sticker is drawn.
  assert.match(nocomment(fn("stkPaint")), /cv\.toBlob\(/, "the sticker's file is not made before the tap");
  const facts = nocomment(fn("stickerFacts"));
  assert.match(facts, /est: !nr && f\.currentPredicted \?/, "a plan with no race, or no prediction, gets an estimate sticker");
  assert.match(facts, /if \(!PLAN \|\| !PLAN\.weeks \|\| !PLAN\.weeks\.length \|\| !profile\.personalized\) return null;/,
    "the example plan would make stickers of a plan that is not the runner's");
  // Save goes native only on the capability flag (never because a handler exists), else the share sheet, else a download.
  const native = nocomment(fn("stkNative"));
  assert.match(native, /window\.__interunStickerNative/, "the page decides it can save to Photos without the build saying so");
  const save = nocomment(fn("stkSave"));
  assert.match(save, /postMessage\(\{ action: "save", data: data, token: STK\.pending \}\)/);
  assert.match(save, /navigator\.share\(\{ files: \[file\] \}\)/, "with no native Photos the sticker is not offered to the share sheet");
});

test("a session's line on the week sticker: its own title, without the bracket, and its distance or minutes", () => {
  const t = new Function(fn("stkSessTitle") + "\nreturn stkSessTitle;")();
  assert.equal(t({ title: "Easy run (40′)", distKm: 7.46 }), "Easy run · 7.5 km");
  assert.equal(t({ title: "Full body (45′)", durMin: 45 }), "Full body · 45 min");
  assert.equal(t({ title: "Rest" }), "Rest");
});

test("the palette is the app's own tokens, as literals (a canvas cannot read var())", () => {
  const css = PAGE;
  const theme = (name: string) => {
    const m = new RegExp(":root\\[data-theme=\"" + name + "\"\\] \\{([^}]*)\\}").exec(css);
    assert.ok(m, "no " + name + " theme block");
    return (tok: string) => (new RegExp("--" + tok + ":\\s*([^;]+);").exec(m![1]!) || [])[1]!.trim().toLowerCase();
  };
  const pal = new Function((/const STK_PAL = \{[\s\S]*?\n\};/.exec(SRC) || [""])[0] + "\nreturn STK_PAL;")();
  for (const [style, tokens] of [["light", theme("light")], ["dark", theme("dark")]] as const) {
    const P = pal[style];
    const want: [string, string][] = [["card", "surface"], ["ink", "ink"], ["soft", "ink-soft"], ["faint", "ink-faint"], ["accent", "accent"], ["line", "line"]];
    for (const [k, tok] of want) {
      const v = tokens(tok).replace(/^#fff$/, "#ffffff");
      assert.equal(P[k], v, "STK_PAL." + style + "." + k + " is " + P[k] + " but --" + tok + " is " + v);
    }
    for (const e of ["easy", "moderate", "hard"]) assert.equal(P.eff[e], tokens("eff-" + e), style + " effort colour " + e);
  }
});

test("native: the screenshot reaches the page, Save writes a PNG with add-only access, and the names match the page's", () => {
  const sw = swiftCode(SWIFT);
  assert.match(sw, /UIApplication\.userDidTakeScreenshotNotification/, "nothing listens for a screenshot");
  assert.match(sw, /window\.__interunScreenshot && window\.__interunScreenshot\(\);/, "the screenshot never reaches the page");
  assert.match(SRC, /window\.__interunScreenshot = function/, "the page has nothing for the screenshot to call");
  // One flag, one handler name, on both sides.
  assert.match(sw, /"window\.__interunStickerNative = 1;"/);
  assert.match(sw, /static let messageName = "interunSticker"/);
  assert.match(SRC, /window\.webkit\.messageHandlers\.interunSticker\.postMessage/, "the page posts to a different handler");
  assert.match(sw, /window\.__interunStickerReply && window\.__interunStickerReply\(/);
  assert.match(SRC, /window\.__interunStickerReply = function/, "the native answer has nothing to land on");
  // ⚠️ The PNG keeps its transparent corners: the bytes go in as a .photo resource typed PNG, never through a JPEG.
  assert.match(sw, /requestAuthorization\(for: \.addOnly\)/, "it asks to read the library when it only needs to add");
  assert.match(sw, /PHAssetCreationRequest\.forAsset\(\)/);
  assert.match(sw, /uniformTypeIdentifier = "public\.png"/);
  assert.match(sw, /default:[\s\S]{0,200}report\(token, false, "unknown action"\)/, "an unknown action is dropped, so a button would spin for ever");
  // Registered in the web view: the flag, the handler, and the screenshot observer.
  const host = swiftCode(HOST);
  assert.match(host, /\+ StickerService\.capabilityJS\(\)/, "the page is never told this build can save stickers");
  assert.match(host, /StickerService\.shared\.attach\(webView\)/, "the screenshot observer is never attached");
  assert.match(host, /add\(StickerService\.shared, name: StickerService\.messageName\)/, "Save posts to a handler that is not there");
  // The Photos permission sentence says what the app adds.
  assert.match(readFileSync(new URL("../ios/InteRun-Info.plist", import.meta.url), "utf8"), /a plan sticker to your photo library/);
});
