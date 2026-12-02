// Taper design.
//
// Evidence (2023 taper meta-analysis + the 2026 deep-research report): reduce volume by ~41–60%
// while maintaining intensity and broadly maintaining training frequency. Duration scales with race
// distance: 5K/10K/half ≈ 7–14 days, marathon ≈ 14–21 days.
//
// ⚠️ TAPER WEEKS ARE MONDAY-ALIGNED AND THE LAST ONE IS RACE WEEK, so a one-week taper is NOT seven
// days — it is however many days of race week precede the race: six for a Sunday race, ZERO for a
// Monday one. The 5K and 10K shipped with weeks: 1 for months, which measured as 0–6 days of easing
// against the report's 7–14, and the week before the race ran at within 1% of peak volume. An elite
// coach's verdict was "the taper is not really a taper for a 10km", and he was right on any weekday.
// Two Monday-aligned weeks give 7 + raceDow days: 7–13, inside the window on every weekday.

import type { RaceDistanceKey } from "../domain/types.ts";

export type TaperPlan = {
  weeks: number;
  /** Fraction of peak weekly volume to run in each taper week (last entry = race week). */
  volumeMultiplierByWeek: number[];
  notes: string[];
};

//
// ⚠️⚠️ THE LEAD-IN MULTIPLIERS WERE DEEPENED ON 2026-08-27 BECAUSE THE TAPER NOW HOLDS ITS
// SPECIFICITY, AND THE TWO CHANGES ARE ONE CHANGE. `qualityContentsFor`'s taper branch used to push
// one hardcoded `vo2-10x1` for every distance — so a marathon runner who had spent a block building
// goal-pace work got one-minute VO2 reps for their final fortnight, and measured with the engine's
// own `computeDistribution`, **0 of 120 taper weeks contained any threshold or race-specific work**
// while the notes below promised "keep marathon-pace touches" and "hold threshold intensity". The
// taper now draws what the peak phase would have drawn, at a reduced dose.
//
// That session is bigger than the one it replaced — for a half, `race-3x10` against `vo2-10x1` is
// about 24 extra minutes in that week — so the week's delivered CUT shrank, and the half fell to
// **29.1%** against the 30% floor `test/generate-plan.test.ts` asserts. The evidence resolves the
// tension explicitly rather than leaving it: volume falls 41-60% while frequency and intensity are
// MAINTAINED, and "the volume cut comes entirely out of Z1-Z3". So the easy and long runs give way
// to make room for the held quality, which is what deepening these multipliers does.
//
// Swept on the test's own fixture (5 days, 21:00 5 km, recreational), last full taper week:
//     5k        0.66 -> 32.2%   0.62 -> 35.7%   0.60 -> 37.4%   0.58 -> 39.1%
//     10k       0.72 -> 34.7%   0.68 -> 37.2%   0.66 -> 39.2%   0.64 -> 40.7%
//     half      0.70 -> 29.1%   0.66 -> 32.1%   0.64 -> 33.3%   0.62 -> 35.5%
//     marathon  0.65 -> 31.9%   0.62 -> 34.5%   0.60 -> 36.3%   0.58 -> 38.0%
//
// ⚠️ THE PICK IS THE SHALLOWEST VALUE CLEARING 33% **THAT IS STILL SHALLOWER THAN RACE WEEK**. Both
// halves matter. The 33% is the 30% floor plus three points of margin, for the reason recorded above
// about 0.4 points of headroom being one keystroke from somebody relaxing the floor instead. And the
// lead-in must stay above the race-week multiplier or the taper stops being progressive — a flat
// taper is the "step" the meta-analysis found worse than a progressive one (SMD -0.51). The 5k at
// 0.58 would have tied its own race week exactly, which is why it is 0.62.
//
// ⚠️ THE 10K IS DELIBERATELY UNCHANGED at 0.72: it already delivers 34.7%, so deepening it would be
// a change with no defect behind it.

//
// ⚠️ THE PERCENTAGES IN THESE NOTES NOW DESCRIBE THE DELIVERED CUT FOR THE TAPER WEEKS BEFORE RACE
// WEEK, AND NOTHING ELSE. They used to quote the multiplier's own arithmetic — 1 − 0.72 = "~28%" —
// which is not what the week falls by, because the multiplier reaches only the easy and long runs
// while the quality session keeps its own length: measured, the 10k's 0.72 delivers 35%, not 28%.
// And the second figure was worse than approximate. RACE WEEK CONTAINS THE RACE, so its
// `plannedDistanceMeters` includes 21.1 km or 42.2 km of it — measured, the half's race week reads a
// 28% cut and the marathon's reads **−0%**, so a note promising "~45%" there was describing a
// quantity nobody can observe. Race week's size is the race; there is no useful cut to quote.

const TAPERS: Record<RaceDistanceKey, TaperPlan> = {
  "1mile": {
    weeks: 1,
    volumeMultiplierByWeek: [0.6],
    notes: ["Short, sharp taper — keep speed, cut volume ~40%."],
  },
  // ⚠️ THE LEAD-IN WEEK IS 0.68, NOT 0.72, AND THE EASY-RUN RAMP IS WHY (2026-08-04). At 0.72 the
  // delivered cut against peak was 27.7% — under the 30% floor `test/generate-plan.test.ts` asserts,
  // and under this entry's own claim of ~28%. It passed for years only because the 5k's biggest week
  // was WEEK 3 of 31: base weeks carry fewer quality sessions, so more easy days, and easy-run length
  // was flat across the whole block, which made an early base week outweigh the entire peak phase.
  // Once easy running ramps, the peak moved to week 27 where it belongs, the denominator became 4%
  // smaller and honest, and this taper's real depth was exposed. Deepening it is the correct direction
  // — the floor is not the thing to loosen — and it sits inside the evidence window while matching the
  // depth the 10k already delivers (33%). The other three distances are unaffected: they already peaked
  // in the peak phase, and their cuts are byte-identical either way.
  //
  // ⚠️ 0.66 rather than 0.68 FOR MARGIN. Swept: 0.68 delivers a 30.4% cut against a 30.0% floor, which
  // is 0.4 points of headroom — the next change to any part of a taper week would trip it, and whoever
  // met that failure would be one keystroke from relaxing the floor instead. 0.66 delivers 32.7%.
  "5k": {
    weeks: 2,
    volumeMultiplierByWeek: [0.62, 0.58],
    // ⚠️ 2026-12-01: the first taper week holds race pace now (4 × 1 km) and the taper keeps its strides (owner, the
    // speed-work audit); race week keeps its short VO2 sharpener. Measured on the fixture: still ~36% (37.9% before).
    notes: ["~7–14 day taper; keep race-pace touches, strides and a short VO2 sharpener while the week before race week falls ~36%."],
  },
  // ⚠️ THE LEAD-IN WEEK IS 0.67, DEEPENED FROM 0.72 ON 2026-09-01 WITH THE BLOCK-LENGTH CAP, and the
  // mechanism is the one recorded for the 5k above: the depth is measured against the plan's own peak
  // week, so anything that changes which week is biggest changes the denominator. Capping the block to
  // Hudson's lengths removes the surplus base weeks a 36-week 10 km plan spent warming up, the peak
  // moved, and this taper's real depth was exposed at **29.9% against the 30% floor** — a tenth of a
  // point under, which is exactly the failure somebody meets and "fixes" by relaxing the floor.
  // ⚠️ 0.67 rather than 0.68 FOR THE THREE-POINT MARGIN THIS FILE ALREADY ESTABLISHED. Swept:
  // 0.72 -> 29.9%, 0.68 -> 32.3%, 0.67 -> 35.1%, 0.66 -> 36.0%, 0.64 -> 37.3%, 0.60 -> 40.1%. 0.67 is
  // the shallowest value clearing 33% and is still shallower than race week's 0.55, so the taper stays
  // PROGRESSIVE rather than becoming a step — the shape the meta-analysis found better (SMD -0.51).
  // ⚠️⚠️ 0.65 SINCE 2026-12-01, DEEPENED FROM 0.67, BY THIS SAME RULE. The first taper week now holds race pace —
  // "4 × 1 km at goal race pace" where it had a 2.9 km Mona fartlek — and an easy day with strides (owner, the
  // speed-work audit), and the week fell only 31.7% against the plan's peak: under the three-point margin, though
  // over the floor. Swept on the fixture: 0.67 -> 31.7%, 0.65 -> 33.7%, 0.64 -> 34.1%, 0.63 -> 35.4%. 0.65 is the
  // shallowest value clearing 33%, and still shallower than race week's 0.55.
  "10k": {
    weeks: 2,
    volumeMultiplierByWeek: [0.65, 0.55],
    notes: ["~7–14 day taper; keep race-pace touches, strides and a short VO2 sharpener while the week before race week falls ~34%."],
  },
  // ⚠️ 0.62, DEEPENED FROM 0.64 ON 2026-09-01, for the same reason and by the same sweep. At 0.64 the
  // capped block delivered 31.9% — passing, but 1.9 points above the floor where this file's own rule
  // is three. Swept: 0.64 -> 31.9%, 0.62 -> 35.4%, 0.60 -> 36.5%, 0.58 -> 38.3%.
  // ⚠️ THE NOTE'S FIGURE MOVED WITH IT. It said "~33%" and the week now falls ~35%; a note describing
  // a delivered quantity has to be re-derived when the quantity moves, which is the class of staleness
  // this file records for the map attribution and the share destinations.
  half: {
    weeks: 2,
    volumeMultiplierByWeek: [0.62, 0.55],
    notes: ["~7–14 day taper; hold threshold intensity while the week before race week falls ~35%."],
  },
  // ⚠️⚠️ THE MIDDLE WEEK IS 0.59 SINCE 2026-12-01, DEEPENED FROM 0.62 — and the TAPER did not get heavier; the PEAK got
  // lighter. A marathon-pace long run week (owner, the speed-work audit) has one short midweek session where its
  // neighbours have two, so on the fixture the block's biggest week fell 57.9 -> 54.0 km and the week before race week,
  // unchanged at 37.0 km, measured only 31.5% under it. The cut is measured against the plan's own peak, so it moved
  // with the peak — the mechanism this file records twice above. Swept: 0.62 -> 31.5%, 0.60 -> 33.0%, 0.59 -> 33.3%,
  // 0.58 -> 34.7%. 0.59 is the shallowest value clearing 33%, still shallower than race week's 0.5. The first week's
  // 0.8 is left alone: it now falls ~18% (21.9% before) and the note says so.
  marathon: {
    weeks: 3,
    volumeMultiplierByWeek: [0.8, 0.59, 0.5],
    notes: [
      "~14–21 day taper; volume falls ~18% then ~33% into race week, keep marathon-pace touches and strides.",
    ],
  },
};

export function taperFor(distance: RaceDistanceKey): TaperPlan {
  return TAPERS[distance];
}

/** Peak-volume reduction achieved by race week, as a percentage (for reporting). */
export function taperVolumeReductionPct(distance: RaceDistanceKey): number {
  const t = TAPERS[distance];
  const last = t.volumeMultiplierByWeek[t.volumeMultiplierByWeek.length - 1] ?? 0.6;
  return Math.round((1 - last) * 100);
}
