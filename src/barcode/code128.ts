/**
 * Code 128 — the barcode on a parkrun barcode card (R5, PLAN.md Track R).
 *
 * Pure, no dependencies. The app draws the bars as inline SVG from `code128Bars`.
 *
 * ⚠️ THE TABLE IS THE STANDARD (ISO/IEC 15417): 107 symbols, each six alternating bar/space widths in modules
 * (stop: seven), every symbol 11 modules wide (stop 13) with an even number of bar modules. The tests check every
 * one of those properties and that no two symbols share a pattern, so a mistyped digit cannot pass silently, and
 * they decode a drawn barcode back to its text with a separate table walk.
 *
 * ⚠️ WHICH CODE SET is a size choice only: a scanner reads Code B and Code C alike and gives back the same text.
 * Digits are packed two to a symbol (Code C) where that makes the barcode shorter, because a shorter barcode has
 * wider bars at the same width on a phone screen, and wider bars scan more easily.
 */

/** Bar/space widths for values 0–106 (103–105 are Start A/B/C, 106 is Stop). */
export const CODE128_PATTERNS: readonly string[] = [
  "212222", "222122", "222221", "121223", "121322", "131222", "122213", "122312", "132212", "221213",
  "221312", "231212", "112232", "122132", "122231", "113222", "123122", "123221", "223211", "221132",
  "221231", "213212", "223112", "312131", "311222", "321122", "321221", "312212", "322112", "322211",
  "212123", "212321", "232121", "111323", "131123", "131321", "112313", "132113", "132311", "211313",
  "231113", "231311", "112133", "112331", "132131", "113123", "113321", "133121", "313121", "211331",
  "231131", "213113", "213311", "213131", "311123", "311321", "331121", "312113", "312311", "332111",
  "314111", "221411", "431111", "111224", "111422", "121124", "121421", "141122", "141221", "112214",
  "112412", "122114", "122411", "142112", "142211", "241211", "221114", "413111", "241112", "134111",
  "111242", "121142", "121241", "114212", "124112", "124211", "411212", "421112", "421211", "212141",
  "214121", "412121", "111143", "111341", "131141", "114113", "114311", "411113", "411311", "113141",
  "114131", "311141", "411131", "211412", "211214", "211232", "2331112",
];

export const CODE128_START_B = 104;
export const CODE128_START_C = 105;
export const CODE128_CODE_B = 100; // in Code C: switch to Code B
export const CODE128_CODE_C = 99; // in Code B: switch to Code C
export const CODE128_STOP = 106;
/** The quiet zone each side, in modules. The standard asks for at least 10. */
export const CODE128_QUIET = 10;

const isDigit = (c: string): boolean => c >= "0" && c <= "9";

/** How many digits in a row start at index i. */
function digitRun(s: string, i: number): number {
  let n = 0;
  while (i + n < s.length && isDigit(s[i + n]!)) n++;
  return n;
}

/**
 * The symbol values for `text`, start and check symbol included, stop excluded — or null if `text` holds a
 * character Code B cannot carry (only printable ASCII, space to tilde) or is empty.
 */
export function code128Values(text: string): number[] | null {
  const s = String(text ?? "");
  if (!s.length) return null;
  for (const ch of s) {
    const c = ch.charCodeAt(0);
    if (ch.length !== 1 || c < 32 || c > 126) return null;
  }
  const out: number[] = [];
  let i = 0;
  let set: "B" | "C";
  const lead = digitRun(s, 0);
  // Start in C when the text opens with four or more digits (or is two digits and nothing else).
  if (lead >= 4 || (lead === s.length && lead >= 2 && lead % 2 === 0)) { set = "C"; out.push(CODE128_START_C); }
  else { set = "B"; out.push(CODE128_START_B); }
  while (i < s.length) {
    if (set === "C") {
      if (digitRun(s, i) >= 2) { out.push(Number(s.slice(i, i + 2))); i += 2; continue; }
      out.push(CODE128_CODE_B); set = "B"; continue;
    }
    const run = digitRun(s, i);
    const atEnd = i + run === s.length;
    // Into C for a run of digits long enough to save symbols: 4+ at the end, 6+ in the middle. An odd run
    // sends its first digit in B, so the pairs line up.
    if (run >= (atEnd ? 4 : 6)) {
      if (run % 2 === 1) { out.push(s.charCodeAt(i) - 32); i++; }
      out.push(CODE128_CODE_C); set = "C"; continue;
    }
    out.push(s.charCodeAt(i) - 32); i++;
  }
  let sum = out[0]!;
  for (let k = 1; k < out.length; k++) sum += out[k]! * k;
  out.push(sum % 103);
  return out;
}

/** The text a run of symbol values carries (start, data, check) — or null if the check symbol is wrong. */
export function code128Decode(values: readonly number[]): string | null {
  if (values.length < 3) return null;
  let sum = values[0]!;
  for (let k = 1; k < values.length - 1; k++) sum += values[k]! * k;
  if (sum % 103 !== values[values.length - 1]) return null;
  let set: "B" | "C";
  if (values[0] === CODE128_START_B) set = "B"; else if (values[0] === CODE128_START_C) set = "C"; else return null;
  let txt = "";
  for (let k = 1; k < values.length - 1; k++) {
    const v = values[k]!;
    if (set === "B") {
      if (v === CODE128_CODE_C) { set = "C"; continue; }
      if (v > 94) return null;
      txt += String.fromCharCode(v + 32);
    } else {
      if (v === CODE128_CODE_B) { set = "B"; continue; }
      if (v > 99) return null;
      txt += String(v).padStart(2, "0");
    }
  }
  return txt;
}

/** The bars of `text`'s barcode, in modules from the left edge of the quiet zone, and the whole width. */
export function code128Bars(text: string): { bars: Array<{ x: number; w: number }>; width: number } | null {
  const vals = code128Values(text);
  if (!vals) return null;
  const widths = vals.concat([CODE128_STOP]).map((v) => CODE128_PATTERNS[v]!).join("");
  const bars: Array<{ x: number; w: number }> = [];
  let x = CODE128_QUIET;
  for (let k = 0; k < widths.length; k++) {
    const w = Number(widths[k]);
    if (k % 2 === 0) bars.push({ x, w });
    x += w;
  }
  return { bars, width: x + CODE128_QUIET };
}

/**
 * A parkrun athlete ID from what was typed: "a 123 456" → "A123456". The letter A and then digits — the A is
 * added when only the digits were typed. "" when it is not one.
 */
export const PARKRUN_ID_MIN_DIGITS = 1;
export const PARKRUN_ID_MAX_DIGITS = 10;
export function parkrunIdFrom(typed: string): string {
  const s = String(typed ?? "").replace(/[\s-]+/g, "").toUpperCase();
  const m = /^A?(\d+)$/.exec(s);
  if (!m) return "";
  const d = m[1]!;
  if (d.length < PARKRUN_ID_MIN_DIGITS || d.length > PARKRUN_ID_MAX_DIGITS) return "";
  return "A" + d;
}
