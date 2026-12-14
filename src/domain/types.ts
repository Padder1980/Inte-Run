// Core domain types for the running-coach engine. Pure type declarations — no runtime code.
// Content (what a session is), scheduling (when), and intensity accounting are kept separate so
// the plan can be adapted along any one axis without disturbing the others.

import type { RaceDistanceKey } from "./units.ts";
import type { Equipment, ExerciseLevel } from "../strength/library.ts";

export type { RaceDistanceKey };

/**
 * What the runner has told us about the strength half of their week — Runna's own five questions.
 *
 * ⚠️ ABSENT MEANS UNANSWERED, AND THE ENGINE MUST KEEP BEHAVING EXACTLY AS IT DID. This is the
 * `weeklyVolumeKm: 30` lesson: a brand-new key cannot be pre-filled from history, because a number
 * nobody chose that reshapes the plan rebuilds every existing runner's block on the first boot after
 * an update, with no tap. `strengthSessionsFor` and `strengthSession` both branch on presence and
 * reproduce today's behaviour byte-for-byte when this is missing; test/strength-prefs.test.ts hashes
 * a whole plan both ways to prove it.
 *
 * ⚠️ AND NOTHING CLAMPS IT ON ITS WAY IN. This carries the runner's ANSWER, exactly as
 * `Athlete.daysPerWeek` does; what the plan can honour is `strengthSessionsFor`'s job. The two were
 * conflated once for running days and the app ended up offering answers it then threw away.
 */
export type StrengthPrefs = {
  /** 0-4 sessions a week. 0 means none — the honest replacement for the old Yes/No. */
  sessionsPerWeek: number;
  /** How long one session may take, in minutes. The exercise count is DERIVED from it. */
  minutes: number;
  /** Which exercises the runner is ready for — gates the catalogue, and scales the set count. */
  level: ExerciseLevel;
  /** Running Focus (legs, calves, trunk) or All-Round (adds an upper-body push and pull). */
  goal: "running" | "allRound";
  /** What they have to train with. Empty is read as bodyweight only. */
  equipment: Equipment[];
};

export type UnitSystem = "metric" | "imperial";

/** Self-reported training background — used to pick defaults, not to gatekeep. */
export type ExperienceLevel = "beginner" | "recreational" | "competitive";

/** A recent representative effort used to seed pace and fitness estimates. */
export type RecentPerformance = {
  distanceMeters: number;
  timeSeconds: number;
};

export type Athlete = {
  /** How many days per week the athlete can train (running + strength share the week). */
  daysPerWeek: number;
  recent: RecentPerformance;
  experience: ExperienceLevel;
  includeStrength: boolean;
  /**
   * The strength answers, when the runner has given them. See `StrengthPrefs` — absent is a real,
   * load-bearing state and means "keep doing exactly what you did before".
   * ⚠️ `includeStrength` is still the on/off switch and is still read first: prefs with
   * `sessionsPerWeek: 0` and `includeStrength: false` must mean the same thing, and both do.
   */
  strength?: StrengthPrefs;
  /**
   * A standalone strength programme (A7) is running alongside this plan.
   *
   * ⚠️ WHEN ACTIVE, THE PLAN SCHEDULES NO STRENGTH OF ITS OWN, AND THAT IS THE WHOLE POINT. A
   * programme materialises its own sessions on real dates; leaving the plan's two in as well would
   * ask a runner to lift four times in a week they asked to lift twice, on days chosen by two
   * different sets of rules that have never heard of each other. The plan says so in a note rather
   * than silently going quiet — see buildNotes.
   */
  strengthProgramme?: { active: boolean };
  /**
   * Age in years, when the runner has given one. Absent is a real state and means ADULT.
   *
   * ⚠️ THE ENGINE READS THIS ONLY TO APPLY THE 12-17 CEILINGS, and they are UK Athletics' own
   * competition rule rather than a coaching preference — see `src/domain/youth.ts` and YOUTH.md.
   * Nothing else in the generator may branch on it: a 40-year-old and a 19-year-old get the same
   * plan, and the masters advice is a separate module that takes its own age.
   *
   * ⚠️ ABSENT MUST KEEP MEANING ADULT, and that is what makes this change safe to ship: every
   * existing profile has no age here, so every existing plan is byte-identical. `DEFAULT_PROFILE`
   * carries no age for the same reason — a default in every stored profile is an answer nobody gave,
   * which is the `weeklyVolumeKm: 30` disaster this file records at length.
   */
  age?: number;
  /** When true the plan starts conservatively (single quality session, gentle volume ramp). */
  /**
   * Coming back from an INJURY — the constraint is tissue tolerance, not aerobic capacity.
   * ⚠️ DISTINCT FROM returningFromBreak, and the distinction is the whole point. The app used to ask
   * "Returning from injury or a long break?" as one Yes/No and treat both as the same thing, which is
   * how it ended up giving an injured runner MORE than double the improvement ceiling while
   * simultaneously shortening their build phase to keep the early weeks conservative. Those two
   * decisions contradicted each other; the owner spotted it.
   */
  returningFromInjury?: boolean;
  /**
   * Coming back from time off while HEALTHY — detrained, but nothing hurts.
   * This is the case the high ceiling was written for: regaining fitness genuinely is faster than
   * gaining it, because the aerobic machinery and the movement pattern were built once already.
   */
  returningFromBreak?: boolean;
  /** Couch-to-5k starter: runs become run–walk intervals and the whole plan stays very gentle
   *  (3 run days, short durations, general strength, no strides or hard intervals). */
  runWalk?: boolean;
  weeklyVolumeKmCurrent?: number;
  /**
   * Stage B8 — the runner's training preference dials. Absent, each is its default and the plan is exactly what it
   * was before them.
   * HOW FAST MILEAGE GROWS: the block's peak as a multiple of the stated weekly mileage (VOLUME_GROWTH). Read only
   * when `weeklyVolumeKmCurrent` is stated — without a mileage there is nothing for it to grow from.
   */
  volumeGrowth?: "progressive" | "gradual" | "steady";
  /** HOW MANY HARD DAYS: "comfortable" keeps one a week outside the peak; "challenging" adds a second to the base
   *  after its foundation weeks, where the week can take it (qualitySessionsThisWeek). */
  hardDays?: "comfortable" | "balanced" | "challenging";
  /** HOW LONG THE LONG RUN MAY GET, in minutes. Never below what the race needs (longRunRangeFor). */
  longRunMaxMinutes?: number;
  maxHr?: number;
  restingHr?: number;
  /**
   * Optional 2 km max-effort time trial (seconds) — the calibration effort, replacing the 1 km on
   * an elite coach's advice (2026-08-02). It anchors the WHOLE pace ladder through `recent` rather
   * than feeding one band, so nothing can invert.
   * ⚠️ This is not a measure of maximal aerobic speed or VO2max, whatever its duration.
   */
  twoKmTrialSeconds?: number;
  /** @deprecated The 1 km trial. Kept readable so plans built before 2026-08-02 still resolve. */
  oneKmTrialSeconds?: number;
  /** Preferred day for the weekly long run (0 = Monday … 6 = Sunday). The rest of the week's
   *  sessions are scheduled around it. Defaults to Sunday (6) when unset. */
  longRunDay?: number;
  /**
   * R9a — the weekdays the runner can run on (0 = Monday … 6 = Sunday). Absent, empty or all seven = any day, which is
   * exactly the plan the engine always built. With ticks, no run but a race on its own date goes on an unticked day
   * (src/domain/available-days.ts). Strength and mobility may still sit on other days.
   */
  availableDays?: number[];
  /**
   * R9c — THE TICKS AS THEY WERE BEFORE A CHANGE, oldest first: a week that starts before the Monday `beforeIso` is laid
   * out on `days` (null or absent: any day), not on `availableDays`. A change of days mid-plan starts from a Monday, so a
   * week already run is never re-laid (its session ids name their weekday). Absent, every week uses `availableDays`.
   */
  availableDaysBefore?: { beforeIso: string; days?: number[] | null }[];
  unit?: UnitSystem;
};

export type Goal = {
  distance: RaceDistanceKey;
  targetTimeSeconds: number;
  /** ISO date (yyyy-mm-dd) of the goal race. */
  raceDateIso: string;
  /** ISO date the plan should start from; defaults to "today" at generation time. */
  startDateIso?: string;
  priority?: "primary" | "secondary";
};

/** Training-intensity-distribution model. Pyramidal is the evidence-based default. */
export type IntensityModel = "pyramidal" | "polarized";

export type Phase = "base" | "build" | "peak" | "taper";

export type SessionType =
  | "easy"
  | "long"
  | "recovery"
  | "threshold"
  | "vo2"
  | "strides"
  /** A rehearsal of race pace in training — NOT the race. See "race". */
  | "race-specific"
  | "strength"
  | "mobility"
  | "cross-training"
  /**
   * The goal race itself, on its actual date. Distinct from "race-specific", which is a rehearsal.
   *
   * ⚠️ Added 2026-08-01. The plan previously ended at a Monday-aligned final week with no race in
   * it at all, so whatever the rotation happened to place on race day was prescribed instead: with
   * a Sunday race the athlete was given a long run ON race day; with a Wednesday race, a recovery
   * jog on the day and the long run four days AFTER they had raced.
   */
  | "race"
  | "rest";

/** Coarse intensity bucket used for training-intensity-distribution accounting. */
export type IntensityBucket = "easy" | "moderate" | "hard" | "none";

export type PaceRange = { minSecPerKm: number; maxSecPerKm: number };

export type RpeBand = { min: number; max: number };

export type HrZone = {
  zone: number;
  label: string;
  minBpm: number;
  maxBpm: number;
};

export type TrainingPaces = {
  /** Slower than easy: shakeout jogs and the seventh-day recovery run. The session whose purpose is
   *  being slow needs a band of its own, or it is run at easy pace and stops being recovery. */
  recovery: PaceRange;
  easy: PaceRange;
  /** "Moderate" — quicker than easy, slower than steady. Fills a real ~30 s/km hole between the
   *  two, and is the gear most coached plans call MOD. Aerobic, still comfortable, RPE 3–4. */
  aerobic: PaceRange;
  steady: PaceRange;
  /** "True tempo" — between steady and threshold. Sustainable for close to an hour, and the gear
   *  long continuous tempo runs actually sit in; threshold is too sharp to hold for 10 km. */
  tempo: PaceRange;
  threshold: PaceRange;
  /** Critical velocity — around 10 km pace. Sits between threshold and VO2: faster than a tempo,
   *  slower than an interval. A session that contrasts threshold and CV blocks (a staple of real
   *  coaching) cannot be written without both bands. */
  cv: PaceRange;
  vo2: PaceRange;
  rep: PaceRange;
  goalRace: PaceRange;
  predictedRaceTimes: Record<RaceDistanceKey, number>;
  hrZones?: HrZone[];
};

export type WorkoutStepKind = "warmup" | "cooldown" | "steady" | "rep" | "recovery";

export type WorkoutStep = {
  kind: WorkoutStepKind;
  label: string;
  durationSeconds?: number;
  distanceMeters?: number;
  targetPaceSecPerKm?: PaceRange;
  targetRpe?: RpeBand;
  /** 1-based position within a repeated block, when applicable. */
  repeatIndex?: number;
  repeatCount?: number;
  /**
   * What to CALL this section on screen, when its `kind` is not the honest answer.
   *
   * ⚠️ The owner asked why a step showing "4 × 20s strides" was badged WARMUP (2026-08-06). It is a
   * warm-up step by kind — it is preparation, it is excluded from training volume — but the badge is
   * what the runner reads mid-run, and "WARMUP" above a set of near-10k-effort strides reads as a
   * contradiction. The generated warm-up's four phases each set this; everything else falls back to a
   * readable form of its kind.
   */
  display?: string;
};

/** A single strength exercise with its prescription — enables per-exercise, per-set logging. */
export type StrengthExercise = {
  /**
   * Stable slug identifying the MOVEMENT, not its position in this session — "squat", "rdl", "soleus".
   *
   * ⚠️ THE SET LOG USED TO BE KEYED ON THE ARRAY INDEX, AND AN INDEX SURVIVES NOTHING. `interun_slog`
   * filed a logged set under `sessionId|exerciseIndex|setIndex` and resolved it back through
   * `RAW.weeks[n].sessions.find(id).exercises[i]` — so changing the plan (a new race date, different
   * days, a different number of sessions a week) renumbered or removed the exercise and every row for
   * it was silently dropped by that reader's own `if (!ex) continue;`. Measured: rebuild the plan with
   * a different long-run day and the history was gone, with nothing on screen to say so.
   *
   * ⚠️ IDS ARE NEVER RENAMED AND NEVER REUSED. A row logged today must still name the same movement
   * in five years, so a rename orphans history exactly as the index did. New library entries get new
   * slugs; a retired one stays retired.
   */
  id: string;
  name: string;
  primary: string;
  secondary: string[];
  sets: number;
  /** Reps or hold, e.g. "3–6", "8–12", "30–45s". */
  reps: string;
  /**
   * Target load as a percentage of one-rep max, e.g. "80%+". Present only where a load is genuinely
   * prescribed — bodyweight and hold exercises carry none.
   *
   * ⚠️ IT IS A FIELD RATHER THAN A SENTENCE BECAUSE THE NUMBER IS THE PRESCRIPTION. The evidence for
   * strength training in runners is specific about load: 31 studies and 652 runners found heavy
   * lifting at or above 80% 1RM improved economy (ES -0.27) and performance (ES -0.47), while
   * submaximal and isometric work produced nothing at all. A "~80%+ 1RM" buried in a paragraph is
   * the one number in the session that decides whether it works, and nothing could read it.
   */
  loadPercent1RM?: string;
  /**
   * Ground contacts per session for a plyometric exercise (sets x reps), so the weekly dose is
   * auditable rather than implied. Absent for everything that is not a jump.
   */
  contacts?: number;
  /**
   * Seconds of rest prescribed between sets. Present only on a session the preference-driven builder
   * produced, because that is the only builder whose duration is DERIVED from it — a legacy session
   * carries no rest figure and must not gain one, or its 45-minute label would change under runners
   * who never answered a question.
   * ⚠️ IT IS PART OF THE PRESCRIPTION, NOT A TIMER SETTING. Three minutes between heavy triples and
   * ninety seconds between sets of twelve are different sessions, and the rest is what makes them so.
   */
  restSeconds?: number;
  /**
   * Equipment this exercise was picked for, copied from the catalogue entry so the session stands on
   * its own — the watch payload, a logged snapshot and the swap picker all read it without needing
   * the library.
   */
  equipment?: string[];
  /**
   * Superset group. Two exercises sharing a number are alternated, so the pair costs one rest rather
   * than two. Absent means the exercise is performed on its own.
   */
  superset?: number;
  /** Movement family the UI uses to pick a schematic demonstration figure. */
  pattern: string;
  /** Slug of a looping demonstration animation (assets/exercise-animations/<slug>.webp),
   *  inlined into the app at build time. Absent for exercises without a bespoke animation. */
  anim?: string;
  cue: string;
};

export type Session = {
  id: string;
  /** 0 = Monday … 6 = Sunday. */
  dayOfWeek: number;
  type: SessionType;
  title: string;
  description: string;
  intensity: IntensityBucket;
  estimatedDurationSeconds: number;
  /** The whole outing, warm-up and cool-down included — what the session sheet shows the runner. */
  estimatedDistanceMeters?: number;
  /**
   * The TRAINING portion only, preparation excluded — what the mileage and intensity models measure.
   * ⚠️ A warm-up is not training volume: it is preparation, run as slowly as the runner likes, and it
   * puts no additional strain on the body. See `isPreparationStep`. Counting it as mileage is what made
   * an additive warm-up look like a 16% volume increase.
   */
  trainingDistanceMeters?: number;
  steps: WorkoutStep[];
  targetRpe?: RpeBand;
  optional?: boolean;
  /** Present on strength sessions: the exercises to perform, for a full breakdown and logging. */
  exercises?: StrengthExercise[];
  source: "generated" | "manual";
  /**
   * STAGES.md §10: this is a walk-run block's KEY RUN — `minutes` without stopping, at a chatting pace — the evidence its
   * checkpoint looks for. Absent on every other session, so a plan without a walk-run block is exactly what it was.
   */
  keyRun?: { minutes: number };
  /**
   * pc-days-raceblock (owner, 2026-11-20): this is a NEW RUNNING DAY being phased in — the short easy run a race block
   * carries while a day the runner added grows to a full run (`phaseInAddedDays`). Absent on every other session, so a
   * plan with no day added is exactly what it was.
   */
  newDay?: true;
  /**
   * 2026-12-04 (the owner: "allow an easy parkrun in Rebuild weeks"): this is the runner's B-race, a 5K, run at an easy
   * pace inside a Rebuild week (applyEasyRace) — an easy run, or the long run it is run inside. Absent on every other
   * session, so a plan without one is exactly what it was.
   */
  easyRace?: true;
};

export type PlannedWeek = {
  /** 1-based week number within the structured plan. */
  index: number;
  startDateIso: string;
  phase: Phase;
  isDeload: boolean;
  focus: string;
  sessions: Session[];
  plannedDistanceMeters: number;
  qualitySessionCount: number;
  /**
   * Stage B7: this week is shaped around a smaller race inside the plan (a "B-race") — the easier week before
   * it, the week holding it, or the week after it — or (2026-12-04, "easy") a Rebuild week holding it as an easy run
   * (applyEasyRace). Absent on every other week, and on every week of a plan without one.
   */
  secondaryRace?: { role: "before" | "race" | "after" | "easy"; distance: RaceDistanceKey; dateIso: string };
  /**
   * Stage B14: the stage of the runner's road this week belongs to (STAGES.md). Present on every week of a plan
   * built with `GenerateOptions.road`, and absent on every week of a plan without one — so a plan built the old way
   * is exactly what it was.
   */
  stage?: StageKind;
};

/**
 * Stage B14 — the stages of a road to a race (STAGES.md §3). "rebuild": running made normal again, no fast running.
 * "base": more running and a first taste of speed. "race": the structured race block, laid back from race day.
 * §10 (decision 2): "walkrun1" builds a runner just getting started to 20 minutes without stopping, "walkrun2" from
 * there to 30 — the two walk-run blocks before Rebuild.
 */
export type StageKind = "walkrun1" | "walkrun2" | "rebuild" | "base" | "race";

export type Plan = {
  goal: Goal;
  athlete: Athlete;
  createdAtIso: string;
  intensityModel: IntensityModel;
  paces: TrainingPaces;
  /** Calendar weeks from plan start to race. */
  totalWeeks: number;
  weeks: PlannedWeek[];
  notes: string[];
};

// ---- Feasibility ----------------------------------------------------------

export type FeasibilityVerdict = "comfortable" | "achievable" | "ambitious" | "unrealistic";

export type FeasibilityAssessment = {
  verdict: FeasibilityVerdict;
  currentPredictedSeconds: number;
  goalSeconds: number;
  /** How much faster (percent) the athlete must get; negative means the goal is already within reach. */
  requiredImprovementPct: number;
  /** Model estimate of the improvement achievable in the time available. */
  projectedAchievablePct: number;
  projectedAchievableSeconds: number;
  weeksAvailable: number;
  rationale: string[];
  /** Present when the raw goal is out of reach — a realistic target for the same date. */
  suggestedTargetSeconds?: number;
};

// ---- Adaptation: missed sessions, injury, RPE -----------------------------

export type SessionOutcome = {
  sessionId: string;
  dateIso: string;
  completed: boolean;
  rpe?: number;
};

export type InjurySeverity = "niggle" | "moderate" | "severe";

export type InjuryRegion =
  | "foot"
  | "achilles"
  | "calf"
  | "shin"
  | "knee"
  | "hip"
  | "hamstring"
  | "itb"
  | "other";

export type InjuryReport = {
  region: InjuryRegion;
  severity: InjurySeverity;
  painWhileRunning: boolean;
  boneStressSuspected?: boolean;
  reportedOnIso: string;
};

export type InjuryAction = "pause" | "reduce" | "cross-train" | "monitor";

export type InjuryAssessment = {
  action: InjuryAction;
  pauseDays: number;
  /** Multiplier applied to running intensity/volume during the affected period (1 = unchanged). */
  intensityScale: number;
  volumeScale: number;
  guidance: string[];
};

export type RpeRecommendation = "ease" | "hold" | "progress";

// ---- Progress / achievements ----------------------------------------------

export type ActivitySplit = { distanceMeters: number; timeSeconds: number };

export type Activity = {
  id: string;
  dateIso: string;
  distanceMeters: number;
  movingTimeSeconds: number;
  /** Ordered splits (per km or per mile) enabling best-effort detection within an activity. */
  splits?: ActivitySplit[];
  type?: SessionType;
};

export type AchievementKind =
  | "fastest-1k"
  | "fastest-1mile"
  | "fastest-5k"
  | "fastest-10k"
  | "fastest-half"
  | "fastest-marathon"
  | "longest-run";

export type Achievement = {
  kind: AchievementKind;
  valueSeconds?: number;
  valueMeters?: number;
  activityId: string;
  dateIso: string;
};
