# Voice coach and coach audio

> Part of Inte-Run's project notes. Moved out of `CLAUDE.md` word for word on 2026-09-28: CLAUDE.md loads
> into every Claude session and had grown to 1.29 MB (about 400,000 tokens), which kept filling the context
> window. The rules that apply to every task stay in `CLAUDE.md`; this file keeps the history, measurements
> and traps for one area. **Add new findings for this area at the END of this file**, dated, in the same style.
> When a code comment or a test says "CLAUDE.md records…", it means these notes now.

## Voice coaching (Kokoro-82M)

- **Catalogue (single source of truth):** `src/live/coach-prompts.ts` — typed prompts (id, text,
  trigger, priority, interrupt, repeat interval, session types). Four original coaches:
  The Guide (voice `bf_emma`), The Pacer (`bm_george`), The Motivator (`bf_isabella`),
  The Technician (`bm_lewis`).
- **Audio:** pre-generated mono MP3s in `docs/voices/<coach>/<promptId>.mp3` + `manifest.json`. The
  in-app controller is the `COACH` object in `web/app.ts` (single reused `<audio>`, priority queue,
  iOS unlock in the start-tap, on-demand caching of only the selected coach, graceful fallback to the
  device voice if a clip is missing).
- **ElevenLabs is the preferred generator** (owner subscribed 2026-07-27): `voice-dev/generate-elevenlabs.py`
  reads the same `prompts.json`, casts coaches from the account's voices into the committed
  `voice-dev/elevenlabs-voices.json`, and writes the same `web/voices/` + manifest. The API key lives
  ONLY in gitignored `voice-dev/elevenlabs-key.txt` (or `ELEVENLABS_API_KEY`) — it must never be
  committed or shipped; the app stays a static player of pre-generated MP3s. Kokoro remains the
  free fallback below.
### Pace cues and "your why" (shipped 2026-07-28)

Beyond the structural cues, the coach now reacts to **how the run is actually going** and to **why the
runner is out there at all**.

- **Pace cues** (`pace-behind` / `pace-ahead` / `pace-on`) and **`keep-going`** are per-coach lines in
  the same catalogue. `coachPaceTick()` in `web/app.ts` speaks only when a verdict has **held for 20s**
  and the last cue was **100s+ ago** — a coach who reacts to every wobble gets muted in week one.
  `pace-on` fires only after a correction, so it affirms rather than chatters.
- **The four "why" questions** (who inspires you / why you run / why this goal / what keeps you going)
  are asked in **plan setup section 6** and editable in **Support › Your why** — one markup builder
  (`whyRowsHtml`) and one wiring path (`wireWhyInputs`) behind both. Stored in `interun_why_v1`.
- `coachWhyTick()` fires **once per run**, at **70% through** (66% for hard sessions) and only when the
  session is **15 min+**. The coach frames the moment; the runner's **own words appear on screen**
  (`whyLiveHtml()`). Rarity is the design: a why that plays every run becomes wallpaper.
- **Per-coach wordings** live in `variants` on `PromptDef`, resolved by `promptTextFor(p, coach)`.
  Catalogue is now **57 prompts × 4 coaches = 228 clips**.

⚠️ **No prompt text may contain a digit.** Clips are pre-generated, so a number can never be spoken
correctly. `test/coach-variants.test.ts` asserts this across every coach.

### Directing a delivery (learned the hard way, 2026-08-03)

The owner supplied a screen recording of a real delivery and asked for a catchphrase to match it.
**Every attempt that processed recorded speech was rejected by his ear; every attempt that changed
what the MODEL was asked to perform was accepted.** That is the rule, not a preference of his:

⚠️ **NEVER time-stretch or splice speech to fake a delivery.** Six versions were produced by
WSOLA time-stretching and mid-phrase splicing, all measured to match the reference's timing to a
few hundredths of a second, and the verdict was *"too jerky and less flowy"*. Matching the numbers
is not matching the performance — the artefacts of stretching a vowel and cross-fading mid-phrase
are audible even when the envelope is right. Delete the DSP and re-ask the model.

⚠️ **`speed` in `voice_settings` re-renders the whole line and COSTS THE ACCENT.** At 0.75 the
Irish accent and the attitude went with it (*"its lost its irish accent and expression"*). It is
not a tempo control on a fixed performance; it is a different performance.

**What DOES work, in order of preference:**
1. `<break time="1.6s" />` in the text — a single continuous take with real pauses. Asked for a
   0.6s and a 1.6s break, the model performed 0.79s and 1.48s and put its own 0.16s hesitation in
   the same place the reference does. Nothing spliced, nothing stretched.
2. **Spelling and punctuation** — `Baaby!` genuinely drawls the word; `Baby?!` reads incredulous;
   `jooob` lengthens it. This is how to lengthen ONE word without touching the rest.
3. `eleven_v3` with direction tags (`[slowly]`, `[shouting]`) — more expressive, but it slows the
   WHOLE line, which was rejected as *"too slow"*.
4. Lower `stability` (~0.28) for a freer read of the same words.

⚠️ **If a splice is unavoidable, join in SILENCE and match the level.** The one acceptable edit is
grafting a replacement first/last word across a pause that already exists, with the level matched
to the word being replaced (different models render at different loudness, and a step in level
reads as a splice however clean the cut). Find the boundary as the **widest** silence — taking the
first gap grafted onto a 0.19s breath and silently collapsed the pause, so the "slowed" version
came out *shorter* than the original.

⚠️ **THE GENERATOR WILL SILENTLY DESTROY A HAND-CUT CLIP.** `HAND_AUTHORED` in
`generate-elevenlabs.py` names the clips whose delivery was settled by ear; they are skipped even
under `--force` (only `--force-hand` re-records them). The hash gate compares (text, voice,
version) and **cannot tell a directed take from a flat read**, so bumping `VERSION` or editing the
wording would revert five rounds of listening to a plain read with no error and no diff to notice.
Same computed-and-discarded trap as `CLASS` and `PLAN.notes`, applied to audio.

⚠️ **Keep the catalogue text equal to what the clip actually SAYS.** The final line dropped its
opening word, so the `sportsman` variant was edited to match. Leaving the old text there would mean
the protected clip and its prompt disagree, and the day the guard is lifted the runner hears
something different from what the catalogue promises.

⚠️ **A hand-edited MP3 leaves `manifest.json` STALE — and `coachSaySequence` schedules from
`clip.duration`.** Measured: `keep_going_2` read 2.70s in the manifest against 3.37s on disk. The
fix is to re-run the generator, which rebuilds the manifest from the files on disk (durations and
bytes both) without regenerating anything. ⚠️ **Run it with NO `--coach`** — the manifest rebuild
loops over the *filtered* coach list, so `--coach sportsman` writes a manifest containing only that
coach and silently strips the other 1160 clips.

⚠️ **Two ElevenLabs features that would have replaced this whole exercise are blocked by API-key
permissions**: `speech_to_speech` (feed in the reference recording, get that exact delivery back in
the target voice) and `speech_to_text` (transcribe with word timings, instead of guessing which of
three "baby"s the owner meant and sending him two files to choose from). Both return
`401 missing_permissions`. Enabling them on the key is a tick-box in his ElevenLabs account and is
worth asking for before attempting to match a supplied performance again.

### Personal voice packs (a coach saying a real person's name)

Pre-generated audio cannot contain an arbitrary name, so this is a **two-tier** design:

- The **shared catalogue stays name-free** and ships publicly — it works for everyone.
- A **personal pack** is generated for ONE name from `PERSONAL_PROMPT_TEMPLATES` (`{name}` slots) with
  `voice-dev/generate-elevenlabs.py --personal "Alfie"`, into `web/voices-personal/<slug>/`, mirrored
  to `docs/voices-personal/` by the build. **Both paths are gitignored** — a person's name and their
  audio must never reach the public repo or GitHub Pages. The owner's pack ("Alfie", 20 clips) is
  baked into his own build only.
- At runtime `coachLoadPersonal()` fetches `voices-personal/<slug>/manifest.json`; a **404 is the
  normal case**, not an error. `coachPersonalPrompts()` only offers a personal line when its clip
  actually exists, so a name-bearing line can never fall through to the robot voice mid-run.
- ⚠️ Every personal trigger must also exist in the shared catalogue — the test asserts it — otherwise
  a runner without a pack gets silence instead of the name-free fallback.
- **The watch needs no pack at all**: it synthesises speech live, so it can say any name. The phone
  sends `whyName` in the watch payload and `WorkoutVoice.frame()` puts it in the sentence.

- **Generation is dev-only and never ships.** Tools live in `voice-dev/` (the Python venv and the
  Kokoro ONNX model are gitignored — regenerate them if absent). Regenerate audio with:
  `node voice-dev/dump-catalogue.ts && voice-dev/venv/bin/python voice-dev/generate.py`.
  Requires `espeak-ng` (system) — Kokoro weights come from GitHub (huggingface.co is blocked in the
  sandbox). Countdowns are stitched from separate number beats so 3-2-1 lasts exactly 3 seconds.

## FOUR FAULTS FROM ONE REAL SESSION (owner, 2026-08-16) — THREE WERE TWO CAUSES

He ran a custom 1 km from his phone and reported four things. **Two of them were the same defect, a
third is almost certainly a consequence of it, and the fourth was unrelated.** All the fixes are
web-only, so they reach a phone over the air on the next launch — no rebuild.

### ⚠️ A DISTANCE ASK WAS CONVERTED TO A STOPWATCH AT BUILD TIME

*"it completed the session far too early (before 1km)"* — and then, crucially, *"I was walking not
running"*, which is what identified it. `buildCustomSession` turned "1 km" into however long a
kilometre ought to take at the runner's planned pace (`wanted = bodyM / 1000 * secPerKm + fixedSec`)
and set a DURATION. The live runtime's gate is `isDistanceGated(step)` = `distanceMeters != null &&
durationSeconds == null`, so a step carrying both ends on the clock. Walking at 8:52/km against a
5:14 budget, the app declared the session complete at **0.59 km**.

⚠️ **THE PLAN'S OWN SESSIONS WERE NEVER AFFECTED** — measured on a real plan, **0 of 487 steps carry
both fields** (62 distance-only, 425 duration-only). The fault is confined to the custom builder,
which is the one place a step was assembled by hand rather than by the session library.

⚠️ **`test/session-builder-distance.test.ts` HAD TWELVE TESTS AND ELEVEN OF THEM PASSED WITH THE BUG
LIVE** (watched, by reverting the fix). Every one measured the session's SHAPE — its length, its
title, its monotonicity, its training distance — and not one asked the question the runner asks: does
it stop where I told it to. The new guard asserts on **the condition the runtime tests**, not on the
presence of a distance, because the old code set `distanceMeters` on nothing here and a future
version setting both would read as fixed while behaving exactly as before.

⚠️ **AND THE FIX BROKE THE FILE'S OWN MEASURING INSTRUMENT, WHICH IS NOT THE SAME AS BREAKING THE
CODE.** `secs()` summed `durationSeconds`, so the moment a body step became distance-gated it read a
20-minute run as **0.0′** and three tests failed. The helper now derives exactly as the app's
`stepSecs` does — a clock if there is one, otherwise distance over target pace. Changing an assertion
to make a fix pass is the trap; changing a ruler that can no longer see the thing it measures is not,
and the difference is whether every assertion keeps its full force. They do: re-broken, only the new
one fails.

### ⚠️ ONE `<audio>` ELEMENT, FOUR WRITERS, AND NOTHING TOLD THEM APART

*"the voice coach was competing with the computer voice"* and *"the selected voice coach kept missing
words out of it's sentences"* are **one defect**. `speakPaceNumbers` waited a **fixed 2600ms** before
stitching the pace numbers onto the same shared element — while the function's own comment claimed,
and had always claimed, that it *"waits for the clip to finish rather than talking over it"*.

⚠️ **MEASURED AGAINST THE SHIPPED AUDIO: SEVEN OF THE NINE PACE CLIPS FOR THE DEFAULT COACH ARE
LONGER THAN 2600ms**, and **all six corrections** are — `pace_ahead_2` 5.28s, `pace_behind_1` 4.92s,
`pace_behind_2` 4.78s, `pace_ahead_3` 4.40s, `pace_ahead_1` 4.16s, `pace_behind_3` 3.03s. So every
pace correction, every time, was cut off mid-word. There is no constant that is both long enough for
the longest clip and short enough to feel like a follow-on; the schedule has to come from the clip.

⚠️ **AND THE CUT ITSELF PRODUCED THE SECOND VOICE.** Reassigning `src` mid-playback raises `error` on
the load being abandoned — and `coachFail` is a PERMANENT `addEventListener` on that element. It read
`COACH.current`, still holding the pace prompt, and read **the entire line out loud in the device
voice** over the fragments. `coachOnEnded` is permanent in the same way and nulled `COACH.current` at
every fragment boundary, starting whatever was queued on top of a half-spoken sentence.

The fix is a token, `COACH.seq`, held by a stitched sentence while it owns the element, plus
`COACH.pendingNums`, a readout that waits for the coach's own line to genuinely end (`coachOnEnded` →
`coachFlushNumbers`). The remaining timer is a **ceiling derived from the clip actually playing**, not
a constant, for the case where `ended` never arrives.
- ⚠️ **`coachStop` must clear all three** or a readout pending when a run is paused or finished
  arrives seconds later over silence, describing a run that has stopped.
- ⚠️ **`coachPlay` releases the token**, so a genuinely new cue takes the element instead of fighting
  it — safe only because `coachPaceTick` fires the cue FIRST and registers the numbers after.
- ⚠️ **The fragment bank was NOT the problem** and was checked before anything was changed: the guide
  has `min_2`–`min_20` and a complete `num_0`–`num_59`. The missing words were the truncation.

⚠️ **`test/coach-audio-sequencing.test.ts` DRIVES THE REAL FUNCTIONS AGAINST THE REAL MANIFEST** with
a fake element on a virtual clock that records every clip stopped before its own end. Asserting on
the source would only pin the shape of today's fix. **Seven of its eight guards fail against the
build he ran that morning**; the eighth is the clip-length measurement, which is a fact about the
audio and correctly true either way.
⚠️ Its overlap check asks *"was there audio still to come when the device voice started"*, not *"did
the speech start before the clip ended"* — **the overlap is simultaneous**, both beginning in the same
tick, so the obvious phrasing measures nothing and reports clean.

### ⚠️ THE MUSIC: I PREDICTED THE WRONG CAUSE, AND THE OWNER CORRECTED IT IN FIVE WORDS

*"Everytime the coach spoke it was knocking my music off and I needed to go back into the music app
and press play again"*. I attributed this to the spurious device voice — the reasoning being that iOS
backs `speechSynthesis` with `AVSpeechSynthesizer`, which takes the session and does not hand it back,
and that the robot was firing on exactly the cadence he described. He answered: **"it wasn't the robot
voice knocking the music off it was the real coach voice."** That single fact rules the whole theory
out, because the recorded clips play through a completely different mechanism.

⚠️ **THE CAUSE IS THAT WEBKIT OWNS THE AUDIO SESSION FOR THE PAGE'S `<audio>` ELEMENT, AND SETS IT
BADLY.** `CoachAudioService.configureSession()` sets `.playback` with `.duckOthers,
.interruptSpokenAudioAndMixWithOthers` at launch (verified: called from `init`) — and `.duckOthers`
implicitly sets `.mixWithOthers`, so the app's own configuration **ducks** music and is correct. But
WebKit manages the shared `AVAudioSession` for media elements it owns, and for a playing `<audio>` it
sets plain `.playback` with **no options at all**. That clears the duck/mix, which makes a cue an
exclusive session that INTERRUPTS other audio — and WebKit never deactivates, so nothing ever tells
the music app it may resume. Hence: stops dead, every cue, and has to be restarted by hand.

**The fix is that Swift plays the coach in the FOREGROUND too, not only when backgrounded.**
`coachAudioEl()` returns a **shim with the same surface as an `<audio>` element** when
`window.webkit.messageHandlers.interunCoachAudio` exists, so every decision — the priority queue, the
stitched pace sentence, the tail trim, the pause checks — stays in the page and there is still exactly
one copy of it. Swift plays one clip per call and reports the end back through
`window.__interunCoachClipEnded`.
- ⚠️ **ONE FILE PER CALL, DELIBERATELY.** Moving the sequencing into Swift would be a second copy of
  it, which is the fix-one-builder-not-the-other trap this file has been bitten by three times.
- ⚠️ **THE DEACTIVATE IS DEBOUNCED BY 700ms**, so the five fragments of a pace sentence duck the
  runner's music once rather than five times. `.notifyOthersOnDeactivation` is the flag that actually
  brings it back up.
- ⚠️ **THE SILENT UNLOCK CLIP MUST NOT BE HANDED OVER.** It is a `data:` URI; Swift would look for it
  in the bundle, fail, and report a failure — which lands in `coachFail` and speaks the current prompt
  in the device voice. An unlock step would have produced a robot voice at every start tap.
- ⚠️ **A REPLY THAT NEVER ARRIVES WOULD WEDGE THE COACH FOR THE WHOLE RUN.** Swift answers via
  `evaluateJavaScript`, which this file already records doing nothing against a suspended content
  process and reporting no error for it. One lost reply leaves `COACH.current` set forever and every
  later cue is discarded as an interruption of a line that finished minutes ago. A 15-second watchdog
  releases it — a ceiling, not a schedule, unlike the 2600ms constant above.
- ⚠️ **IT DEGRADES RATHER THAN DISAPPEARING.** No handler (a browser, the PWA, any build whose Swift
  predates this) uses the real element exactly as before, and a failure reported from Swift falls
  through to the ordinary error path.

⚠️ **THIS ONE IS NATIVE, SO IT DOES NOT TRAVEL OVER THE AIR.** Everything else in this section is in
`docs/index.html` and reaches a phone on the next launch; this needs a rebuild.

### ⚠️⚠️ AND THAT ASYMMETRY NEARLY SHIPPED A SILENT COACH — THE OTA TRAP HAS A SECOND HALF

`CLAUDE.md` has said since the OTA work that a page needing a new native bridge "degrades gracefully
(it guards `window.webkit.messageHandlers.*`)". **That is only true when the HANDLER is new.** Here it
was not: `interunCoachAudio` has been registered since the locked-phone work, so the guard passed on
every existing build — which then falls through `default: break` on an action it has never heard of
and **silently discards it**. The page would have handed over every clip, none would have played,
no reply would have come back, and the coach would have said nothing for an entire run. The page half
was **already pushed to `main`** when this was spotted, so it was minutes from reaching the owner's
own phone, which is running the previous build.

**The gate is a CAPABILITY FLAG** — `window.__interunCoachNativePlay`, injected by `WebHost` at
document start — and `coachNativeAudioBridge()` requires it. An old build sets nothing, gets `null`,
and uses its `<audio>` element exactly as before.
⚠️ **Bump the flag when the CONTRACT changes; never widen it back to a handler-exists check.**
⚠️ **The general rule, which is what this cost:** an OTA page may only ask the native side for
something new behind a flag the native side itself sets. A message-handler name is not a version.

⚠️ **`dSessOpts` NOW RECORDS WHO OWNED THE SESSION WHEN THE CLIP STARTED**, printed in
Support › Your data as `session duck+mix` or `session none`. **`none` is somebody else holding it;
`duck+mix` is this app.** It exists because a wrong diagnosis was argued confidently once already
today, and a stopped music track looks identical whatever took the session.

### ⚠️ THE NATIVE HARDENING WAS ALL ON THE OTHER PATH

Worth knowing before diagnosing the next audio report: every fix in the 2026-08-08 coach-audio work
landed on `CoachAudioService`, which is gated `guard UIApplication.shared.applicationState ==
.background`. **On a screen-on phone run none of it runs at all** — every cue comes from the page's
shared `<audio>` element, which has no session management, four unsynchronised writers, and (until
this change) a permanent `error` handler wired straight to the device voice. Two audio systems, and
the one that had been audited was not the one he was hearing.

### ⚠️ A MAPPING GUARDED WHERE IT IS DECLARED IS NOT GUARDED (2026-08-20)

Ruling 7's "one session-to-effort-colour mapping" was asserted at `SESSION_EFFORT`, the table. Three of
twenty-five re-breaks escaped with that single root cause, and the third was **the owner's own defect
restored**: `effortOf` and `runEffort` could be reverted to the intensity-keyed branching that painted a
tempo rust, and the whole suite stayed green. **A table nobody is forced to read is a suggestion.**
The guard now asserts BEHAVIOUR at the two readers — for every member of the SessionType union, both
must return exactly what `sessionEffort` returns — plus that neither carries a second opinion
(`intensity`, `targetRpe`, a hard-list) to fall back on. All three breaks caught.
⚠️ **The general rule: guard the READERS, not the declaration.** A derived collection proves the table is
complete; only a behavioural check proves anything consults it.

### ⚠️ THE UTC/LOCAL DATE TRAP FIRED A THIRD TIME, AND TRAVEL IS WHAT EXPOSED IT (2026-08-21)

`test/heat-custom.test.ts` built its dates from LOCAL getters (`getFullYear/getMonth/getDate`) while the
app's `todayIso()` is `new Date().toISOString().slice(0, 10)` — UTC, deliberately. East of Greenwich
after midnight UTC the two differ, so the test seeded a plan starting on the LOCAL date and then asked
the app for the UTC one: every session lookup missed and **six BLOCKER guards were red** on a machine
whose only unusual property was its timezone. ⚠️ **THE MAC WAS ON EEST BECAUSE THE OWNER WAS IN RHODES**
— the first firing of this trap caused by somebody travelling, and it would have reproduced for any user
or CI runner at UTC+3 or further east. Fixed by using `toISOString().slice(0, 10)`, and now proven across
six timezones including both sides of the date line (UTC, Athens, Los Angeles, Kiritimati UTC+14,
Pago Pago UTC-11, Kolkata UTC+5:30).
⚠️ **RUN A DATE-SENSITIVE TEST UNDER `TZ=Pacific/Kiritimati` AND `TZ=Pacific/Pago_Pago` BEFORE BELIEVING
IT.** Those two are 25 hours apart, so anything that depends on which day it is fails in one of them.

### ⚠️ A CLAIM THAT DEPENDS ON THE TRACE IS NOT A CLAIM (2026-08-21)

The locked-screen fix's report said the wrong-direction pace cues were "gone". Re-measured on a
realistic-noise trace with no Doppler they are **halved, not eliminated**. The distance numbers
(+85.1% → −0.4%) reproduce on every trace; the cue count does not, because it depends on how noisy the
replayed fixes are. State which of the two a figure is before quoting it.

## HALFWAY, AND THREE MOMENTS THAT HAD NEVER FIRED (owner, 2026-08-16)

Asked for after reading a generated inventory of every line the coach can say
(`voice-dev` → `~/Desktop/InteRun-coach-lines.md`, regenerate with `node /tmp/gen-cue-doc.mjs`).

### ⚠️ THREE MOMENTS HAD LINES, HAD AUDIO FOR ALL NINE COACHES, AND NOTHING PLAYED THEM

`threshold-hold`, `interval-work` and `strength-start` — six prompts, 54 recorded clips, dead since
the catalogue was written. **Nothing failed and nothing was missing**; no code path ever passed those
strings to `coachTrigger`. Found by asking, for every trigger in the union type, whether its name
appears anywhere in `web/app.ts`, `session-runtime.ts` or `WorkoutManager.swift` — worth re-running
after adding any trigger, because the catalogue compiles perfectly either way.
⚠️ **`fragment` and `countdown` answer that sweep with a false negative** — they are played by clip
id, not by trigger — so read the result, do not automate on it.

⚠️ **`strength-start` COULD NOT FIRE BY CONSTRUCTION.** A strength session is one `steady` step at
RPE 6–7 with no pace and no distance, which is indistinguishable from a tempo run *by kind*, and
`coachStepTrigger` branched on kind before it ever asked what kind of SESSION it was in. So a set of
squats got "settle into your tempo". The session type is now checked first, and a test pins the
ordering — checking the kind first is the whole bug, so "it contains the string" is not enough.

### THE SESSION'S HALFWAY IS MEASURED IN THE SESSION'S OWN CURRENCY

*"based on distance if its a session measured by distance or time if its a session driven by
minutes"*. It was always the clock (`snap.elapsedSeconds >= target * 0.5`), so the runner who dialled
a kilometre and walked it was told they were halfway a long way short of 500 m — the same class of
error as that run ending on a stopwatch, from the same reported session.

⚠️ **A SESSION HAS NO GATE; ITS STEPS DO, AND THEY DISAGREE. THE LONGEST STEP DECIDES.** Both obvious
rules are wrong, and each is wrong on a real session:
- *"all steps distance-gated"* → a 6 km run **with a strides block** is not all-distance, and that is
  precisely the case this exists for.
- *"any step distance-gated"* → an interval session's 6 × 1 km makes it a distance session, but its
  warm-up and cool-down carry no distance at all, so halfway lands in the wrong place.

The longest step is what the session IS — the piece a runner would name if asked what they were
doing, and the piece the title was written from.
⚠️ **THE LENGTH GATE STAYS ON THE CLOCK** (`target > 120`). "Is this long enough to have a halfway
worth announcing" is a question about time; converting it to a distance needs a pace, which is the
thing that varies. Only *what is measured* changed.
⚠️ **No distance total → fall back to the clock**, never guess.

### HALFWAY THROUGH THIS SECTION — AND IT TURNED ON TWO OF THE THREE BY ITSELF

⚠️ **`threshold-hold` AND `interval-work` ALREADY WERE THIS CUE.** "Mid-block hold" and "mid-rep
hold-on" are the same moment for hard work, written months ago. So `coachSectionHalfwayTrigger`
routes a `rep` to `interval-work`, a `steady` block in threshold/race-specific to `threshold-hold`,
and everything else to the new `section-halfway`. Adding a generic line *alongside* them would have
been two lines competing for one moment; instead the generic one covers only what they do not.

⚠️ **`snap.stepProgress` IS ALREADY MEASURED IN THE STEP'S OWN GATE** (distance for a distance-bound
step, the clock for a timed one — see `session-runtime.ts`), so this needed no unit logic of its own
and cannot disagree with the progress bar the runner is looking at. Feature 1 needed new logic
because a *session* has no gate; feature 2 did not because a *step* does.

Every guard below is a place it would otherwise be noise, and all are tested:
- ⚠️ **`st.total > 1`.** A one-section session's midpoint IS the session midpoint — the same sentence
  twice, seconds apart, on a plain easy run.
- ⚠️ **Keyed on `index + ":" + repeatIndex`.** Keyed on index alone, a set of six long reps announces
  the first and is silent through the other five: they share a step index.
- ⚠️ **Long enough to have a middle:** ≥ 240 s or ≥ 800 m, judged in the step's own gate. Without it
  a set of short reps turns the coach into a metronome.
- ⚠️ **Never within 45 s of the session halfway.** On a two-section run the midpoints can be seconds
  apart, and "you're halfway through" then "halfway through this section" is the coach contradicting
  itself about what it is counting.
- ⚠️ **Reset in `coachResetSession`,** or run two of an app session starts believing section one is
  already done.

### ⚠️ REGENERATING AUDIO ON THIS MAC — THE DOCUMENTED CLOBBER WAS REAL AND IS NOW RESOLVED

`web/voices/` held **244 clips across 4 coaches** against `docs/voices/`'s **1305 across 9**, exactly
as this file warned. The safe order, and it matters:
1. **`rsync -a --delete docs/voices/ web/voices/` FIRST.** `docs/` is the committed truth; the build
   mirrors web → docs, so generating against a stale local copy and building destroys the rest.
   Doing this also brings the manifest's hashes across, which is what makes step 3 cheap.
2. `node voice-dev/dump-catalogue.ts`
3. `python3 voice-dev/generate-elevenlabs.py` — **with NO `--coach`**, or the manifest rebuild loops
   over the filtered list and strips every other coach. The hash gate then generated **exactly the 18
   new clips (856 characters)** and left the two `HAND_AUTHORED` ones alone.
4. `node web/app.ts` — and **do NOT `git checkout -- docs/voices/` this time.** That restore is right
   after an accidental clobber and wrong after a deliberate regeneration.
5. Verify: `git status --short docs/voices/` should show **only the new files plus the manifest**.

⚠️ **`voice-dev/venv-el` WAS A SYMLINK TO ITSELF** ("too many levels of symbolic links"). Recreated.
⚠️ **The manifest rebuild needs `soundfile`**, which is not stdlib — and the script imports it *after*
generating, so a missing dependency spends the API credit, writes the clips, and then dies before
writing the manifest. Install it first; a second run is otherwise needed and pays twice.

### ⚠️ TWO FULL-WIDTH BUTTONS PUT SIDE BY SIDE ARE NOT A PAIR

*"those button look clunky and are different sizes"* (owner, 2026-08-16, of the heat card). They were.
`.primary` and `.bk-btn2` were both written for a **full-width stacked** button, so each carries its
own `margin-top` (**16px against 9px** — that alone stops the tops lining up inside a flex row), its
own padding, its own radius, and **only one of them has a border**. `.heat-acts > button { flex: 1 }`
made them the same width and disguised nothing else.

`.act-pair` + `.ap-yes` / `.ap-no` is one box with two fills, used by both heat rows.
⚠️ **THE BORDER IS THE ONE THAT BITES.** A 1px border on one of two side-by-side buttons makes it 2px
taller for free, and padding cannot compensate without the two drifting apart the next time either is
touched. Both declare `border: 1px solid transparent`; only the colour differs.
⚠️ **`.ap-yes`/`.ap-no` MAY SET COLOUR AND NOTHING ELSE** — the guard fails on padding, min-height,
radius, font-size or margin in either, because that is the mechanism by which a pair comes apart.
⚠️ **It also reached the 44px tap target**, which neither original did in this row.
⚠️ **`.heat-acts` was DELETED, not left unused** — an orphaned rule is what the next person copies.
Measured after: both buttons **170 × 44, tops aligned**, in light and dark. Five deliberate re-breaks
were each watched failing the guard.

⚠️ **THE PORT SQUATTER FIRED, EXACTLY AS THIS FILE WARNS.** A leftover `http.server` from an earlier
session held the port, the new one exited into a log, and the first check read the OLD build — the
giveaway was `act-pair` appearing **0 times** in a page that demonstrably contained it. `lsof` first,
then `curl | grep` for a symbol you just added, before believing anything on screen.
⚠️ **AND A `data-theme` WRAPPER DIV DOES NOT SWITCH THE THEME.** The blocks are `:root[data-theme=…]`,
so a side-by-side "light vs dark" harness renders two identical LIGHT panels and looks like proof.
Set `document.documentElement.dataset.theme` and screenshot twice.

## OPEN BUGS (confirmed on real hardware, 2026-07-29)

### 1. Coach audio when the phone is locked or pocketed — FIXED 2026-08-08, unproven on hardware

⚠️ **THE NATIVE FIX EXISTED SINCE 2026-08-07 AND WAS INERT.** `CoachAudioService` was written, wired
and shipped — and `coachPushWatchCueMap()` posted a map containing **ZERO files, across all 13
triggers**, measured. `coachScheduledPrompt` read `LIVE.session.type`, and **`LIVE` is null at both
call sites by construction**: the watch-initiated one is a live-tick handler for a run the phone is
not recording, and the phone-initiated one sets `LIVE = null` two lines later because the WATCH is
the recorder. The read threw, a `try/catch` swallowed it, every trigger returned null. So
`playWatchCue` could never return true, `WatchBridge` always fell through to `evaluateJavaScript`
against a suspended page, and the coach went silent the moment the phone went in a pocket — which is
the owner's report *"the voice coaches only said the start but then nothing after"*, against the fix
written for it. **A feature can be fully wired, fully tested and completely dead.**

**Seven defects, found by audit and each verified before fixing:**
1. **The empty cue map** (above). `coachScheduledPrompt(trigger, idx, type)` now takes the type; both
   call sites pass one (the wrist's own live tick carries `type`, and `startOnWatch` has the session).
2. ⚠️ **`{action:"clear"}` wiped the WRIST cue map as well as the phone schedule** — and `stopLive()`
   posts it, and every bottom-nav button calls `stopLive()` whenever a run is not live. **Tapping
   Today during a watch run silenced its coach for the rest of the run.** Split into `clearSchedule`.
3. ⚠️ **A DISTANCE-gated step froze the schedule's clock.** `coachNativeSchedule` summed
   `st.durationSeconds`; a "6 × 1 km cruise", a hill rep and an 80 m stride carry none, so every later
   cue was scheduled that much too early. Measured: **19 of 267 sessions**, worst "6 × 1 km cruise /
   60″ jog" — schedule believed 30 minutes against an actual 62, so the whole workout's cues arrived
   in its first half. Uses `stepSecs` now, the same helper the session builder uses.
4. ⚠️ **`AVAudioPlayer.play()`'s Bool was discarded, and the page was told the line had been spoken
   BEFORE it was known to have sounded.** A refused play was indistinguishable from success: cue
   burnt, no repeat on unlock, and on a wrist run the page fallback skipped. Now honoured — but
   ⚠️ **`played.insert` stays BEFORE the play**, deliberately: deferring it re-selects a permanently
   failing cue every second forever and blocks every later one. Only `report()` is conditional.
5. ⚠️ **`applicationState != .active` was the wrong gate.** `.inactive` covers the app being ON SCREEN
   with the page's timers alive — Control Centre open, a banner, the instant after unlocking — so both
   players fired and the runner heard the line twice, overlapping, from two audio sessions. Now
   `== .background`; a locked screen reaches it in a fraction of a second.
6. ⚠️ **THE SESSION WAS ACTIVATED AT LAUNCH WITH `.duckOthers` AND NEVER DEACTIVATED.** Ducking lasts
   as long as the session is ACTIVE, not as long as a clip plays — so the runner's music sat at
   reduced volume from launch until force-quit, and since `init()` runs on background wakes it could
   start with the app never appearing on screen. **This is the exact failure `CoachAudioService`'s own
   header refuses to introduce via a silent keep-alive track, arrived at by a different route.**
   The session now belongs to `CoachAudioService` alone: configured at init, activated per clip,
   deactivated on `audioPlayerDidFinishPlaying` with `.notifyOthersOnDeactivation`.
   ⚠️ `.interruptSpokenAudioAndMixWithOthers` replaces `.mixWithOthers` — a podcast PAUSES for the cue
   instead of being talked over at duck volume, which is not intelligible and reads as a quiet coach.
7. ⚠️ **Nothing anywhere observed `AVAudioSession.interruptionNotification`.** A call, Siri or an alarm
   deactivates the session; AVAudioPlayer re-activates implicitly on the next `play()`, so it is not
   the permanent death it looks like — but every cue whose moment falls inside the window is consumed
   by the scheduler and never heard, and nothing recorded that it happened. Now observed and counted,
   along with `mediaServicesWereResetNotification`.

⚠️ **THE BELT AND BRACES, AND THE MOST IMPORTANT PART: `speakOnPhone` NOW GETS AN ACK.** It returned
true on *send*, and every caller reads that as "the phone has this, stay quiet" — so when the phone
was reachable but played nothing, **both devices were silent, each believing the other had it.** The
phone now replies `played: true/false` (true only when a clip actually sounded; **optimistic only when
the app is in the FOREGROUND**, because `evaluateJavaScript` against a suspended content process does
nothing and returns no error), and `WorkoutVoice.fallback(for:text:)` speaks it on the wrist when the
answer is no. A synthesised line a second late is a poor coach; a whole run with none is not one.
⚠️ The fallback deliberately says nothing for `countdown` (the beats have passed) or for encouragement
triggers — a robot is worse than silence for those.

⚠️ **TWO PLAY PATHS WERE COLLAPSED INTO ONE.** `play(_ cue:)` was a near-identical copy of `playFile`,
and every hardening above landed in `playFile` first — so all of it would have missed the SCHEDULED
cues, which are the entire locked-phone feature. Third firing of the fix-one-builder-not-the-other trap.

⚠️ **`Support › Your data` now carries a `coach:` line** (`CoachAudioService.lastStatus` →
`window.__interunCoachAudio` → `coachDiagLine()`): scheduled / played / stale / missing / failed /
wrist hits / interrupts / map size / last event. **A silent coach looks identical whatever the cause**
— empty map, suspended page, refused session, missing clip — and until this existed there was no way
to tell them apart from a runner's report. Same precedent as `__kbDiag` and `LIVE.gpsDiag`.

✅ **THE TREADMILL IS A DECIDED NON-GOAL, NOT AN UNFIXED BUG (owner, 2026-08-08):** *"I don't think
the treadmill needs the voice coach (if i change my mind we can introduce it)"*. An indoor run has no
GPS by design, and the location stream is what keeps the app process alive between cues — a one-second
`Timer` does not tick in a suspended app. Making it work means running GPS on a session with no use for
a position, purely as a keep-alive: battery and the blue location indicator for nothing. He was asked
and declined.
⚠️ **So `startIndoor()` no longer posts a native schedule at all.** It used to, and the schedule was
accepted, stored and silently discarded — and a schedule that is silently discarded is
indistinguishable from one that works, which is precisely how the wrist cue map went a whole release
posting zero clips. The coach still speaks on a treadmill **while the screen is on**; what is not built
is surviving the screen locking.
⚠️ **`gpsFallback()` also lands in `startIndoor()`** when an OUTDOOR run fails to acquire GPS, so that
run inherits the same limit — and nothing can be done about it there either, because the keep-alive
would be the very signal that just failed. Worth knowing before it is reported as a separate bug.

⚠️ **NONE OF THE COACH FIX IS PROVEN ON HARDWARE** — it needs a real run with the phone locked, and the
`coach:` line in Support › Your data is what will settle it. ⚠️ **The Road Map step `p2-audio` is
therefore NOT ticked yet**, deliberately: the map's rule is that only verifiable work is ticked, and a
wrongly-ticked step destroys its value.

### 1b. The original diagnosis, kept because it is still correct

⚠️ **`CLAUDE.md` used to claim going native fixed this. It did not.** The audio *plumbing* is right:
`InteRunApp.init()` sets an `AVAudioSession` of `.playback`/`.spokenAudio` and activates it, and
`audio` **is** in `UIBackgroundModes` in `ios/InteRun-Info.plist`. Verified both.

**The real cause is the trigger, not the output.** Coach cues are fired from
`setInterval(liveTick, 200)` → `coachTick(snap)` inside the WKWebView, and **all** coach audio is an
`<audio>` element on the page — `grep AVAudioPlayer ios/InteRun/` returns nothing. When the screen
locks, iOS suspends/throttles the web content process, the interval stops firing, and nothing ever
asks for the next cue. An audio session only keeps *already-playing* audio alive; it cannot keep JS
running. (This is the same suspension the `GeolocationShim` already works around by buffering and
replaying fixes — that shim is direct evidence the web process does get suspended mid-run.)

**Do not "fix" it with a silent looping keep-alive track without thinking about ducking.** The session
is configured `.duckOthers`, so a permanently-playing silent track risks holding the runner's music
ducked for the entire run — a worse bug than the one being fixed.

**The proper fix** is a native audio path: hand the cue queue (or the whole schedule) to Swift and let
`AVAudioPlayer` play `docs/voices/<coach>/<id>.mp3` while backgrounded, so iOS treats it as a media
app. Only testable by actually running with the phone locked.

### 2. Watch screens are hard to read mid-run — redesign brief captured

Not a defect, a legibility problem. See **`WATCH-REDESIGN.md`** for the full brief, transcribed from
reference screenshots that no longer exist. Read that file rather than re-deriving it.

---

## THE REGULAR REMINDERS — A 70-MINUTE LONG RUN HEARD FIVE LINES (owner, 2026-11-18)

*"I did a 70 minute long run on Sunday and there were no regular voice commands. The only commands i received
were; start, pause, restart, halfway through the session and then the end message."*

⚠️ **THOSE FIVE ARE THE WRIST'S `speakOnPhone` LIST, WORD FOR WORD** (`WorkoutManager.swift`: session-start,
paused, resumed, halfway, session-complete — plus the count-in and step changes, and a one-step long run has
no step changes). That identifies the run as **watch-recorded** without seeing it: a phone-recorded run with
the phone locked would not have said halfway (it was never on the native schedule). The diagnosis rests on
that match, not on his data — ask him if a later report doesn't fit it.

**Three holes, one symptom:**
1. ⚠️ **The wrist never sent the regular cues.** The form reminder (`technique`, every 4 min on easy / long /
   recovery) and the kilometre line (`milestone-distance`) lived only in the page's `coachTick`, and `coachTick`
   does not run on a watch run (`LIVE` is null — the wrist records). `recordSplits` played a haptic and said
   nothing. The cue map had carried `milestone-distance` clips for months "ahead of the wrist" — no sender.
2. ⚠️ **The locked-phone schedule (phone-recorded runs) carried step changes and the finish and nothing else** —
   no form reminders, no halfway, no keep-going. On a one-step long run: an hour of silence.
3. ⚠️ **`coachTick` rode on `liveUpdate`, which `renderLiveNow` skips when the live screen is not mounted** — so
   glancing at another screen mid-run silenced every reminder and pace call until the runner came back. The
   guard was written to stop DOM errors; silencing the coach was a side effect.

**The fix (web layer over the air + one native build for the wrist):**
- **Wrist:** `recordSplits` sends `milestone-distance` **once per batch, after the loop, only while running**
  (a late HealthKit sum can cross two km at once). The ticker sends `technique` on the phone's own grid
  (`techniqueFirst` 120 s / `techniqueEvery` 240 s, held equal to `COACH_TECH_FIRST_S` / `_EVERY_S` by a test)
  for `isRelaxedSession` (easy / long / recovery — the same list as `coachTechType`, and now what `slowIsFine`
  reads), and **never within 20 s of the last line it handed the phone** (`lastPhoneCueAt`, stamped in
  `speakOnPhone`): the phone plays one clip at a time and answers a second as "already playing", which drops it.
  Both reset per run in `reset()`. Out of range, the wrist's fallback for both is **silence** (no robot).
- **Page:** `technique` joins `WATCH_CUE_TRIGGERS`. **`keep-going` is still ahead of the wrist** (its keepGoing
  speaks a NAME; wiring it through the phone is still the owner's open decision).
- **One grid for both players.** Form reminders and keep-going now sit on fixed seconds of the run
  (`coachTechSlot` / `coachKeepSlot`), not "time since the last one". A slot is spent once its second passes,
  whoever held the clock. ⚠️ The old stamps could not do this: the native player cannot tell a FROZEN page what
  it said, so on unlock the page found four minutes since its own last reminder and said another at once.
- **`coachNativeOwnsClock()`** — hidden page + native available + not indoor + **a schedule actually posted**
  (`COACH.schedPosted`; a free run has no steps and posts none, so it keeps the page's own reminders). While it
  holds, `coachTick` spends the reminder slots silently. ⚠️ **A halfway in KILOMETRES is still the page's to say**
  (only the page can see distance; it is never on the schedule).
- **`coachScheduleReminders`** adds to the locked-phone schedule: form reminders (skipped within 30 s of any other
  line; a distance session stops at 90% of its PREDICTED finish), halfway for a session measured in minutes, and
  keep-going from 80% for a timed session, **never in a cool-down or a recovery jog** (the page used to say "this
  is the part that counts" during cool-downs — fixed in both). ⚠️ **The kilometre line cannot be scheduled**: a
  guess at when a km passes is the coach saying something untrue. The page says it on its next wake.
- ⚠️ **A reminder the page says in the foreground re-pushes the schedule**, and the schedule starts after the slots
  already spent — or the phone locking within the next second hands Swift a due, not-yet-stale line to say again.
- **`coachSchedulePick`** applies the runner's "how often" setting to both lists handed to Swift. ⚠️ "Minimal" was
  minimal only while the phone was in the hand: the live coach always dropped P_AMBIENT lines, the schedule and
  the wrist map never asked. It mattered little with step cues only; it matters with a reminder every 4 minutes.
- **`coachTickOffScreen(at)`** from `gpsUiTick` and `indoorUiTick`: ticks the coach only when `#lElapsed` is NOT
  mounted, so it still runs exactly once per tick.
- The schedule is now sorted by time — Swift takes the first DUE cue in list order.

**Tests:** `test/coach-regular-reminders.test.ts` (18): his 70-minute run locked from the start has no silence over
5 minutes; no form reminder within 30 s of another line; a distance session gets no scheduled halfway/keep-going;
no keep-going in a cool-down (schedule and page); a just-said reminder is not handed over again; the page keeps
the old rhythm in the hand (121 s, then every 240 s); **locked mid-run and unlocked: every reminder once, by one
player, nothing said on unlock**; Minimal holds on the locked phone; the wrist sends both cues, once per batch,
on the page's grid, waits 20 s, resets per run, stays silent out of range; the off-screen tick. **8 of 8
re-breaks caught** (4 page, 4 Swift; files copied aside and restored byte-for-byte).
⚠️ The locked-moment test unlocks at 2950 s, not 3000 s: 3000 is itself a reminder boundary (120 + 240 × 12), so a
line there is the next reminder on time, not a catch-up, and the test could not tell them apart.

⚠️ **UNPROVEN ON HARDWARE.** The page half reaches the phone over the air on push; the wrist half needs a native
build on his watch (TestFlight 562 predates it). A watch run with the phone in a pocket is the proof: expect a
line at every kilometre and a form reminder every four minutes, and `coach:` in Support › Your data showing
`wrist N/N` climbing.

### Also found the same day (pre-existing, not the coach)

`test/strength-log.test.ts` "the migration carries v1 rows across" had started failing **on the unchanged
build** (proved in a scratch worktree of HEAD): its `summary()` fixture passed the start date on the athlete,
which `generatePlan` never reads (`options.startDateIso ?? goal.startDateIso ?? isoToday()`), so the summary
was built from TODAY while the raw plan was built from 2026-09-21. The two agreed by accident until today passed
the capped block's own start; from mid-November every week index named a different Monday and the migration
matched nothing. A fixture fault, not an app fault — the app builds PLAN and RAW from one start.

## A walking break never hears "jog" (pc-tempowalk, 2026-11-19)

Of the two `recovery-start` lines, `recovery_2` ("Good rep. Jog easy and let the heart rate come back.") tells the runner to jog.
"4 × 10′ tempo / 2′ walk" now really walks its breaks (notes/plan-sessions.md, same date), so:

- **`PromptDef.jog`** marks a catalogue line that says jog; `promptsFor(trigger, type, { walkBreaks })` and
  `selectPrompt(…, { walkBreaks })` leave those lines out. `recovery_1` ("Recover now. Ease right down…") suits both and is what
  a walking break hears. The guard checks the mark against the TEXT, so a new line saying jog without the mark fails.
- **`COACH.walkBreaks`** = `coachWalkBreaks(session)`: every recovery step's label says walk and none has a pace. Reset to false
  in `coachResetSession`; set in `beginLive` (a phone run), `startOnWatch` (a run sent to the watch) and on the wrist tick's
  new run id (a run started on the watch, matched to today's session by title). Both pickers read it: `coachTrigger` (live)
  and `coachScheduledPrompt` (the lists handed to Swift for the locked phone and the watch), so it is web-only — no rebuild.
- The watch's own fallback for `recovery-start` is "Recover.", which was already right for a walk.

## The kilometre readout and the thirty-second warning (owner, 2026-11-24)

*"On the voice cues, I would like an update on the pace of the last KM and the average KM each time i hit a new KM"* and
*"30 seconds before the end of a section/beginning of a new one it should tell me to prepare for the next section, or if
its the last section that i'm 30 seconds from the session ending."*

**The readout.** "Kilometre four. Last kilometre, five minutes forty-three. Average pace, five minutes fifty." — stitched
from the number bank in the coach's own voice. Three new fragments per coach: `frag_kilometre`, `frag_last_km`,
`frag_average` (recorded with ElevenLabs, then re-trimmed to `FRAGMENT_PAD_MS` = 8 ms each end: the ElevenLabs generator
pads everything 55 ms, so a NEW fragment must be re-trimmed by hand and the generator re-run to rebuild the manifest's
durations — measured 55/55 ms before, 8/8 after).
- `coachSplitIds(km, split, avg)` builds the list. **No average at kilometre 1** (it is the split). **Only paces the bank
  holds** — 2:30 to under 21:00, after rounding — else null and the plain `milestone-distance` line. The count is dropped
  past 59 (no clip). ⚠️ **The same rule is written in Swift** (`CoachAudioService.splitClipIds`) for the pocketed phone;
  `test/km-readout.test.ts` holds the two to the same bounds and the same ids in the same order.
- **Phone run:** `checkSplits` puts `km`, `splitSec` (0 when `est`) and `avgSec` (the run clock at the boundary over the
  km — the overview's average at that moment) on the split cue; `coachRouteCue` reads it out when measured, else the
  plain line. `coachSplitReadout` **waits its turn**: a line sounding → `pendingNums` (flushed by `coachOnEnded`, the pace
  correction's hand-off); a stitched sentence in flight → `coachFlushNumbers`' bounded retry. **Page hidden + Swift able
  (`window.__interunCoachNativeSeq`, set by WebHost) → `playSeq`**, the whole sentence to Swift at once, so a page frozen
  between fragments cannot stop it after "Last kilometre".
- **Watch run:** `recordSplits` sends `milestone-distance` with `extra: ["split": [km, last, avg]]` and the words as
  `text` — **only when one kilometre was timed on its own** (`crossed == 1`); two in one batch share one stretch of time
  and get the plain line. Phone in the hand → `__interunWatchCue(trigger, text, split)` → `coachSplitReadout`. Phone in a
  pocket → `WatchBridge.forwardCue` → `CoachAudioService.playWatchSplit`, which finds each clip in the cue map under
  `"clip:" + id` (the page files the whole bank there: `coachWatchClipIds`, derived from the catalogue) and plays them
  back to back (`playSequence`, chained in `audioPlayerDidFinishPlaying`, the session held active between clips). A
  missing clip → the plain line, never half a sentence. A line already sounding → the readout queues behind it.
  ⚠️ **A readout in flight GIVES WAY to a step change** (`playWatchCue`'s "already playing" guard skips `seqActive`) —
  suppressing the step line would leave the runner in an unannounced section. Out of range, the wrist speaks the `text`
  itself (`WorkoutVoice.fallback` says a cue's text first): numbers are information, so the robot is allowed here.
- ⚠️ **`coachSaySequence` and `coachFlushNumbers` asked only about `LIVE`**, which is null on a watch run — every
  stitched sentence stopped before its first word. They ask `coachRunLive()` now (the phone's run, or `WATCH_LIVE` running).

**The warning.** Two triggers, `section-ending` (two wordings, rotate) and `session-ending` (the last section, and so a
one-step run), nine coaches each; none says "jog" or names the next section (the step-start line does that).
- `coachPrepTick` (page): once per section (`COACH.prepKey`, reset per run), only for a section of **60 s or more**
  (`PREP_MIN_SECTION_S`), when **30 s or less** is left (`PREP_LEAD_S`), never in the last 8 s (spent, not said). A
  section in metres is timed at the pace actually held in it (`lapPaceSecPerKm`, else current) — never the prescription —
  and silent without a believable pace. It waits out a stitched sentence while more than 15 s remain.
- **Locked phone:** `coachNativeSchedule` schedules the warning for a **timed** section whose start is exact — nothing
  in metres before it (`coachPrepScheduled`) — and not one the page already said. Everything else the page says on its
  next wake (`quiet` spends only what the schedule holds).
- **Wrist:** `prepTick` on the same constants (`prepLeadSec` 30, `prepMinSectionSec` 60, held equal to the page's by the
  test), `prepSpokenStep` reset per run; both triggers are in `WATCH_CUE_TRIGGERS`, and the test derives every literal the
  wrist hands `speakOnPhone` (ternaries included) and checks each has clips mapped.

**Seen:** a simulated 2 × 3′ session in the browser at 20× — the warning 26–28 s before each of five section ends, "30
seconds to go" 26 s from the finish, kilometre 1 without an average, 2 and 3 with, and a readout landing on a step line
waiting for it. ⚠️ **UNPROVEN ON HARDWARE:** the watch half and the pocketed phone's `playSeq` / `playWatchSplit` need the
new native build on his phone AND watch, then a real run. 5 of 5 re-breaks caught (files copied aside, restored byte-identical).
- ⚠️ **Found in self-review before shipping, both fixed:** (1) the hidden page sent `playSeq` even while one of its own clips
  was playing through Swift — `playSequence` takes the player, so that clip never reported its end and the page's queue sat
  on the shim's 15 s watchdog. It goes native only when nothing is sounding; otherwise it waits, and `coachFlushNumbers`
  sends the waiting readout to Swift itself while hidden. (2) A warning Swift said with the phone locked was not spent on the
  page — `__interunCoachPlayed` marks the prompt's history, but the two `section-ending` wordings rotate, so unlocking
  inside the thirty seconds said the other one. It now sets `COACH.prepKey` for the section on the run's clock. 7 of 7
  re-breaks caught in all.

## Three silent lines on a watch run — the phone was back on build 583 (owner, 2026-11-29)

*"I still didn't hear any of the pace notifications at each KM (i thought we had fixed this). It didn't tell me i was close to
finishing my session. There were no voice coaching for my motivation elements i wrote in the app."*

**Read off his phone, not guessed** (USB, phone unlocked; it stays on this Mac, nothing sent anywhere):
- `xcrun devicectl device info apps --device 9AC09027-… --bundle-id com.interun.app` → **bundle version 583**.
- `devicectl device copy from --domain-type appDataContainer --domain-identifier com.interun.app` works (`containerAccessible`):
  `Library/WebKit/WebsiteData/Default/<salt>/<salt>/LocalStorage/localstorage.sqlite3` (+ `-wal`, UTF-16LE values) holds the
  runs, the coach settings and the why answers; **`Library/Preferences/com.interun.app.plist` holds the native coach log**
  (`interun_coach_audio_status`), **the cue map Swift plays from** (`interun_coach_cuemap_v1`) and the last watch payload.
  ⚠️ This is the fastest way to settle any "the coach didn't say X" report: it beats asking him four questions.
- The run: `watch-09207844…`, "32′ long run", one Steady step, 5.77 km in 32:00, five splits, started 18:41 UTC — **recorded on
  the watch**. Coach Storyteller, "chatty". Status: `sched 0 . played 22 … wrist 16/16 … map 94` — the phone app was in the
  background (wrist cues take the native path only then), every wrist cue it got played, none was unmapped.
- **The cue map held 15 triggers and 79 number clips, and none of the six clips added since 583** (`frag_kilometre`,
  `frag_last_km`, `frag_average`, `section_end_1`, `section_end_2`, `session_end_1`). The page posting it was new (it carried
  `clip:min_*`, which only `coachWatchClipIds` since 7200fb6 posts) — so the PAGE was current and the BUNDLE was old.
- **When:** `Library/Caches/com.apple.dyld/InteRun.dyld4` is dated 26 Nov 19:45 (a new binary) and a new WatchConnectivity
  folder `BF4D53CC…` appeared at 19:46 (the watch app re-paired). The 24 Nov Mac install (`/tmp/interun-dev`, built at 11:14)
  had worked; something put build 583 back two days later. No session on this Mac installed anything on 26 Nov, and 583 is
  the newest build on TestFlight, so **TestFlight is the likely source** — unproven. Either way, the cure is the same: put the
  new build ON TestFlight, so whatever TestFlight installs is new.

**The three, each with its cause:**
1. **No pace at each kilometre.** Build 583 (phone and watch) predates the readout: no `frag_*` clips in the bundle, no
   `playWatchSplit`, and the 583 wrist sends a plain `milestone-distance`. He would have heard the plain kilometre line
   ("milestone_*"), which says no pace. Already built (7200fb6); needs the new build installed again.
2. **Not told he was close to finishing.** Two lines could have said it, and both were impossible on that night:
   (a) the 30-second `session-ending` — the 583 wrist has no `prepTick` and the bundle has no clip (16/16 with zero misses
   means the wrist never sent it: an unmapped trigger counts as a miss); (b) the wrist's own `keepGoing` ("Nearly there…",
   from 80%, every 240 s: 25:36 and 29:36 on this run) — **spoken by the watch's synthesiser from the watch speaker**.
3. **No motivation lines.** The wrist's `WorkoutVoice.whyMoment` says his answer in the watch's own computer voice at 66%
   (a long run counts as hard there: 21:07 on this run); the payload carried all four answers and the name. It never goes
   through the phone: `why-*` is not in `WATCH_CUE_TRIGGERS` and the wrist never calls `speakOnPhone` for it.
- ⚠️ **THE PATTERN: everything the wrist says ITSELF goes unheard; everything it hands the phone is heard.** The 2026-11-18 report
  listed only phone-routed lines too. Likely his headphones are on the phone, so the watch speaker is lost under music and wind;
  it is unproven whether the watch synthesiser speaks at all in a pocket-phone run, and it does not matter — the cure is the same.
  **Open, needs his yes + a watch build:** the wrist hands `why-*` and `keep-going` to the phone (recorded clips in the coach's
  voice exist for all four `why-*` triggers and `keep-going`, and his personal pack can say the name); the synthesiser stays
  the fallback. His own written words can only ever be said by a synthesiser, which is the design question to put to him.

**What shipped (web, over the air): the page says when the iPhone app is too old for its coach.** `coachAppGap()` checks every
`RC.ALL_PROMPTS` line against `COACH.byKey` for the chosen coach (the bundle's `voices/manifest.json` in the app) plus the
`__interunCoachNativeSeq` capability, and names what is missing in his words ("your pace every kilometre", "the 30-second
warnings", "N other coach lines"). Shown as a notice at the top of Profile › Voice coaching (`#coachGap`, filled in place by
`coachGapPaint` once the manifest loads — never a render, it is the profile form) and as a line in Support › Your data
(`#coachGapDiag`; `wireDataView` loads the manifest only while unknown and changes the line's text). Never asked in a browser:
the web version's voices come from the same deploy as the page. A current `docs/voices/manifest.json` has all 153 lines for
all nine coaches (measured), so a current build shows nothing. `test/coach-app-gap.test.ts` (7): build 583's pack (today's
minus the six) names both features and exactly six ids; today's pack is silent for every coach; the web never asks; old Swift
alone names the readout; an unnamed missing line is counted; nothing claimed before the manifest loads; reachability (the
settings, Support, no re-render). **2 of 2 re-breaks caught** (files copied aside, restored byte-identical).

### The reasons and keep-going now go through the phone (his yes, same evening)

*"Yes, route them through the phone"* — the open decision of 2026-11-18 (keep-going speaks a name) is settled.
- **Wrist (Swift — needs a native build):** `WorkoutManager.whyTick` and `keepGoingTick` replace `WorkoutVoice.whyMoment` /
  `keepGoing`, which decided AND spoke with the synthesiser. Both now `speakOnPhone`, wait for a quiet phone (20 s since the
  last line handed over — a line arriving while another plays is dropped as "already playing"), and follow the PAGE's rules,
  held equal by test: the why at 70% (66% on `coachWhyTick`'s hard list: threshold, vo2, race-specific — ⚠️ the wrist's old
  list counted a long run as hard) of a session of 15 min+, once per run; keep-going on `COACH_KEEP_FROM` /
  `COACH_KEEP_EVERY_S` (0.8 / 300 s; the wrist's old rhythm was every 240 s) for `coachKeepType` (threshold, vo2, long),
  the slot spent even when easing, silent in a cool-down or recovery jog and in the last minute (the 30-second warning's).
  `whyTriggers` is a literal map (inspire/reason/goal/anchor → `why-*`) so the test can check each against the cue map.
- **The words:** the reason goes with its framed sentence as `text`, so if the phone cannot play it, the reply handler's
  `fallback` has the wrist say his own words (worth a robot: they are his). Keep-going goes with no text: out of range it is
  silence, as for the form reminder.
- **Page (over the air):** the four `why-*` triggers join `WATCH_CUE_TRIGGERS`. `coachScheduledPrompt` now prefers a personal
  pack's named line when one has a clip for this coach, as `coachTrigger` always has, and `coachSchedulePick` looks its
  priority up among the personal prompts. ⚠️ **ARCHIVES LEAVE PERSONAL PACKS OUT** (`make-project.py`, ACTION=install — his
  2026-09-29 ruling), so a TestFlight build plays the name-free line; only a build installed from this Mac says the name.
- **No phone Swift change:** `CoachAudioService.playWatchCue` plays any trigger in the cue map, so builds 628 and later play
  these the moment a rebuilt watch sends them.
- `test/wrist-why-keepgoing.test.ts` (7), including the real `coachPushWatchCueMap` driven for his long run (the four reasons
  and keep-going present, also under Minimal) and the named line winning only with a clip. **4 of 4 re-breaks caught**
  (wrist speaks first, keep-going in a cool-down, the triggers left out of the map, the named line ignored); files copied
  aside and restored byte-identical. Compiled for device with the release Xcode: no errors, no new warnings.
- ⚠️ UNPROVEN ON HARDWARE until a build after 628 is on his watch and a run of 15 minutes or more passes 70%.
- **Shipped in build 633** (uploaded to TestFlight 2026-11-29 21:47, release Xcode; ios-native.md has the checks). Pushed to
  main as bf6b5f1 after `verify OK … tests 2325/0 ×3 tz`.

## Halfway, the reason and keep-going on a km session with a warm-up (pc-live-clock-km, 2026-11-30)

Those three lines time themselves from `LIVE.session.estimatedDurationSeconds`, which `withGeneratedWarmup` set from
`durationSeconds` alone — so on a session with a generated warm-up and kilometre steps (km reps, cruise miles, the km-set
easy runs, race day) all three came far too early ("6 × 1 km cruise": halfway at 20′ of 72; race day's reason 23′ into a
marathon). The total now counts every step (`sessionStepSecs`). Nothing else in the coach reads it: the 30-second warning,
step cues and "session complete" are placed per step. Full reader list and the guard: notes/plan-sessions.md, last section.

## "Kilometre" said on its own sounded strange — re-recorded with the sentence that follows (owner, 2026-12-01)

*"The pace voice cues worked well - However the first pronunciation of kilometre sounded very strange"*. The first is
`frag_kilometre` (the readout's opening word); "Last kilometre," was fine. Measured on the shipped clips: read alone, the
word was performed as a finished sentence — the pitch falling into a creak at the end (Guide 196 → 70 Hz, Pacer 145 →
89, Motivator down to 78) and, for the Guide, a 0.22 s hole before "-tre" — and then "four" followed it.
- **The fix changes what the model is asked to perform, never the audio** (this file's rule): `FRAGMENT_CONTEXT` in
  `generate-elevenlabs.py` passes ElevenLabs' `next_text` ("four. Last kilometre, five minutes forty-three. …"), which
  conditions the read without being spoken. Re-recorded for all nine coaches: no fall into creak, the longest pause
  inside the word now 20–100 ms. ⚠️ Not heard by anyone in this session — his ear is the test; if one coach still
  sounds wrong, regenerate that one (`--coach` is unsafe for the manifest: delete its clip and run with no `--coach`).
- **The context is part of the clip's hash** (`hash_text`), in the gate AND the manifest rebuild, so adding a context
  regenerates exactly that clip; `--dry-run` lists what a run would generate without spending anything (it said 9).
- **New fragments are now trimmed to `FRAGMENT_PAD_MS` by the generator itself** (`polish_and_write(..., pad_ms)` for
  `trigger: "fragment"`), so the hand re-trim recorded above is no longer a manual step.
- `test/watch-crown-focus.test.ts` holds each coach's shipped hash to the context hash, so a plain re-read fails there.
- ⚠️ Voices ship in the native bundle: the phone hears the new clip only after a native build.

## Only start, stop and "30 seconds to go" on a custom run — not found in the code (owner, 2026-12-05)

*"When I started my run, it only did the start, stop and 30 seconds to go voice cue."* The run was his 5 km custom run, which
also ticked the wrong session (notes/plan-sessions.md, last chapter) — that half points to a WATCH-recorded run started from
the custom run's card.

**Checked, and NOT the cause:** nothing in the coach treats an added run differently. Measured in a real browser: a 5 km
custom easy run's watch payload is the same shape as a planned run's (`type: "easy"`, one steady step of 5000 m, pace band,
`durationMin`, `distanceKm`), so the wrist's `isRelaxedSession`, `targetSeconds`, halfway (`sessionProgress`), `prepTick`
and `recordSplits` all get what they get for a planned 5 km. `coachPushWatchCueMap(s.type)` is pushed by `startOnWatch` for
it as for any session; a phone run keeps the extra's id and steps through `withGeneratedWarmup(heatApplied())`.
"30 seconds to go" can be either `session-ending` or the Motivator's `section-ending`, so it does not identify the path.

**So the cause is on his phone, not in the code — asked for, not guessed.** Road Map step `pc-coach-1205`: the `coach:` line
from Support › Your data (sched / played / wrist N/N / map) and whether he recorded on the watch or the phone; or the phone on
USB, unlocked, and read it off with `devicectl` (this file, 2026-11-29 chapter: `com.interun.app.plist` holds
`interun_coach_audio_status` and the cue map). On 2026-12-05 the phone showed as "unavailable" to `devicectl`. Things to
look for first: a phone back on an old build (the 2026-11-29 story, `coachGapDiag` line), the coach's "how often"
setting (Minimal drops some lines on every path, `coachSchedulePick`), and `wrist N/N` with N small (the wrist not reaching the phone).

### His coach line, same day — the lead (2026-12-05, later)

Recorded **on the watch**. His Support › Your data: `coach: sched 0 . played 0 . stale 0 . missing 0 . failed 0 . wrist 0/0 .
interrupts 0 . session - . map 103 . last: cuemap received: raw __NSDictionaryM, 103 triggers`; web layer downloaded
2026-12-05 11:00; coach voices complete, 153 of 153.
- ⚠️ **That line says nothing about the run.** `CoachAudioService`'s counters (`dWatchOK`, `dFired`, …) are in memory and start
  at 0 on every launch; the phone app launched afresh at 11:00 (the web-layer check and a new cue map), after his morning
  run. So the run's own counts were lost when the app was next opened. Only the phone over USB (`devicectl`, the
  2026-11-29 chapter) or a log that survives a relaunch could show them.
- **The lead:** the three lines he heard are exactly the wrist's OWN fallback lines (`WorkoutVoice.fallback`): `sayStart`,
  `sayComplete`, and for `session-ending` the literal "Thirty seconds to go." — his words. Everything whose fallback is
  silence by design (`milestone-distance` without text, `halfway`, `technique`, `keep-going`) was what he did not hear.
  That fits the phone **not playing any wrist cue on that run** (unreachable, or the message erroring / the reply saying
  not played), with the wrist covering what it covers. Unproven: a kilometre readout carries `text`, which the reply/error
  fallback would have spoken in the watch's voice — unless each batch crossed more than one km, or the send itself returned
  false (unreachable at that moment: then no fallback runs at all).
- Asked him: did those three sound like the watch's computer voice? A yes confirms the phone was out of the loop.
- Worth building (Swift, needs a rebuild — offered, not done): keep the coach counters per run across a relaunch, so the
  next report can be read from Support › Your data.
- ⚠️ **HIS ANSWER RULES THE LEAD OUT:** the three lines were in his COACH's voice, so the phone played them. The phone
  was in the loop at the start, in the last 30 seconds and at the finish; only the middle lines (kilometres, halfway,
  form reminders, keep-going, his reasons) were lost. Code alone cannot say which side dropped them: the wrist sends all
  of them through `speakOnPhone`, and `WatchBridge.forwardCue` plays them natively only when the app is not in front.
  **The evidence still on his phone:** every cue that arrived is in the unified log (`SelfCheck.logger`: "watch->phone cue
  <trigger> active=<bool>", "coach audio …"). Plugged in, unlocked: `sudo log collect --device-udid 9AC09027-7780-558A-824A-2C535D8203D2
  --last 12h --output ~/Desktop/interun.logarchive` (needs his password, so he runs it), then
  `log show ~/Desktop/interun.logarchive --predicate 'eventMessage CONTAINS "watch->phone cue" OR eventMessage CONTAINS "coach audio"'`.
  Cues missing from it = never sent by the wrist (or never delivered); present with `active=false` and no "played" = the
  native player dropped them.

## The coach line keeps the last run's counts across a relaunch (his yes, 2026-12-05)

So the next "the coach said too little" report can be read from Support › Your data, with no Mac.
- **`CoachAudioService`** saves every counter with the run it belongs to (`interun_coach_run_v1`: id, kind, start time,
  sched / fired / stale / missing / failed / wristOK / wristMiss / interrupts, session options, last) on every `save()`,
  and `restoreRun()` brings them back first thing in `init`. The line now starts `run <kind> <d MMM HH:mm>` (local time)
  so it says which run it is about.
- **`beginRun(id:kind:)`** starts the counts again, only for a NEW id: the wrist's live tick (`WatchBridge.forwardLive`,
  kind "watch"), and the page's new `runStart` message — `beginLive` (kind "phone") and `startOnWatch` (kind "pending").
  A pending run is ADOPTED by the wrist's first tick within 15 minutes, not reset, so the phone's count-in stays counted.
  A run started on the watch itself is reset by its first tick, so a count-in the wrist sent before it is not counted.
- ⚠️ **Needs a native build** (Swift); the page's `runStart` is ignored by older builds (`default: break`), so it is safe
  to reach the phone over the air first. Compiled for device with Xcode-beta (Release, generic iOS): no errors, no new
  warnings in the two files.
- `test/coach-run-log.test.ts` (3, Swift from source with comments stripped): saved and restored, every counter; reset
  only for a new id and the pending adoption before the reset; the three boundaries wired. **4 of 4 re-breaks caught.**

## His run of 6 December on build 670: the phone got only 3 lines from the watch all run (2026-12-06)

His coach line, read at 12:50, after a watch run started at 10:21: `run watch 6 Dec 10:21 . sched 0 . played 6 . stale 0 .
missing 0 . failed 0 . wrist 2/3 . interrupts 0 . session duck+mix+interruptSpoken . map 103 . last: cuemap received`.
He heard nothing after the count-in.

What it says, read against the code:
- `wrist 2/3`: in the whole run only THREE cues reached `forwardCue` with the app not in front (only those are counted;
  `playWatchCue` / `playWatchSplit`). Two played, one did not (with no clip or a refused play the wrist speaks
  `WorkoutVoice.fallback`, which is silent for most triggers). A 5 km run should have sent about five kilometre readouts,
  halfway, and the start and finish on top.
- `played 6` = the phone's count-in plus those two lines. `failed 0`, `stale 0`: nothing the phone tried to play failed.
- `last: cuemap received` is the page pushing the map when he reopened the app; no note after the run's last play.
- `run watch` means the wrist's live tick DID reach the phone at least once (beginRun adopted the pending run).

So the missing lines were never handed to the phone's native player. Two ways that happens, and the counts cannot
tell them apart:
1. **The watch could not reach the phone at that moment** (`speakOnPhone` → `s.isReachable` false → returns false).
   For `milestone-distance` (the km readout), `halfway`, `technique`, `section-ending` / `session-ending` and
   `keep-going` every caller is `_ = speakOnPhone(...)`: on false NOTHING is said, by design ("deliberate silence,
   never a robot"). Only start, pause, resume, complete and step changes fall back to the watch's own voice.
2. **The app was in front** (`applicationState == .active`): the cue goes to the page by evaluateJavaScript and is
   not counted.

The phone's unified log has a `watch->phone cue <trigger> active=` line for every cue that arrived. Asked him where the
phone was (pocket, armband, left behind) and whether he wore headphones, and to which device. Not fixed yet.
- His answer: **phone in a pocket, AirPods on (connected to the phone).** So the phone was in Bluetooth range all run and
  its sound went to his ears — the count-in proved that. The lines were lost BEFORE the phone's player: either the watch
  judged the phone unreachable at each cue (`isReachable` false → silent by design for km/halfway/section cues) or the
  cue arrived while the app counted as active and went to a page iOS had suspended. Only the phone's log
  (`watch->phone cue … active=`) separates the two; next step is `sudo log collect` with the phone plugged in.
- **Wednesday 9 December, same build 670: "all of the voices worked fine"** (his words, 11 December). So the 6 December
  loss is intermittent, not something 670 broke, and the phone's log for that morning is now past its ~12-hour window.
  Left open: the next bad run's coach line (kept across relaunches since 670) is the evidence — ask for it the same day,
  with the phone's log if he is at the Mac. ⚠️ The coach line alone cannot separate "watch judged the phone
  unreachable" from "cue went to a page while the app counted as active"; a per-run list of the wrist cues that
  arrived (trigger + active) in the coach line would, without the Mac.

## The coach line says where each wrist line went (2026-12-11, his "Yes, build it")

Built so the next quiet watch run explains itself from one Support screenshot, without the Mac:
- **Watch** (`WorkoutManager.cueTrail`, `trail(_:_:)`): every line `speakOnPhone` could not hand over, as
  `trigger:why` — `unreach` (`isReachable` false, never sent), `err` (sendMessage's error handler), `noplay` (the phone
  replied it played nothing). Cleared in `reset()`, capped at 40, sent as `live["cueTrail"]` on EVERY live tick (empty
  too, so "none" is proof rather than silence).
- **Phone** (`CoachAudioService.logWristCue`, `setWatchLost`, `shortCue`): `WatchBridge.forwardCue` logs each arrival
  as `km ok` (played natively), `halfway page` (app counted as active → the page) or `x page?` (native had nothing →
  last-resort page). `forwardLive` stores the watch's latest list. Both reset in `beginRun` for a NEW run (not on
  adopting a pending one), saved/restored with the run (`interun_coach_run_v1`).
- The coach line ends `. arrived: c3 page, start ok, km ok, … . watch lost: km:unreach, … | none | not reported`.
  "not reported" = no live tick carried a list (an older watch build, or the phone never heard a tick).
- Reading it: lines in `watch lost` as `unreach` → the watch could not reach the phone (cause 1 of the 6 December
  chapter). Lines in `arrived` as `page` while the phone was pocketed → cause 2. Neither list holding a line → the watch
  never decided to say it.
- Guards: `test/coach-run-log.test.ts` (tests 4 and 5), 7 of 7 re-breaks caught. Compiled for device with the release
  Xcode (BUILD SUCCEEDED; the only warning, the AVAudioPlayerDelegate conformance on the class line, predates this).

## B13 · The coach says the runner's own first name (built 2026-12-16, design (a) — his choice)

His ask (2026-09-29): *"The voice coach should say the name of the person who has the account during the sessions."*
PLAN.md B13 put three designs to him; on 2026-12-16 he chose **(a) the phone's own voice for the name alone** —
free, private, but a second voice. So the name is a separate word, never spliced mid-sentence: "Adam." then the
recorded line. (The personal packs above are a different thing: the coach saying the name of the runner's *why*
person, recorded in dev for one build.)

- **The rules are pure, in `src/live/coach-name.ts`** (exported to `RC`): `NAME_TRIGGERS` = session-start, halfway,
  final-effort, session-complete — all once-a-run lines, so a run hears the name at most four times;
  `spokenFirstName` (first word, letters/apostrophe/hyphen only, ≤24 — "@runner99" or an emoji is not a name and
  would be spelled out); `nameBeforePrompt` (never before a personal pack's line, which already names someone);
  `onDeviceNameVoice` — ⚠️ **an on-device (`localService`) voice only, English, or none.** Chrome's "Google …"
  voices are spoken by Google's servers, so a network voice would send the name off the phone. No voice → no name.
  That is why no `PRIVACY_FLOWS` row and no policy change was needed: nothing new leaves the phone.
- **The page:** `coachPlay` asks `coachNameFor(prompt)`; with a name it says it (`coachSayName`) and plays the clip
  (`coachPlayClip`, the old body of `coachPlay`) when the name ends — only if the line is still wanted (`COACH.gen`
  and `COACH.current` unchanged: a newer cue or `coachStop` during the name wins). A 2.5 s watchdog
  (`COACH_NAME_WAIT_MS`) covers an utterance that never reports its end. Switch: `COACH.cfg.sayName` (absent = on),
  "Say my name" in Profile › Voice coaching (`coachNameQHtml`, in the `voice` topic's list).
- ⚠️ **In the iPhone app the page never speaks the name itself.** The web view's own speech would take the audio
  session from under the runner's music (the 2026-08-16 lesson), so Swift says it, behind the capability flag
  `window.__interunCoachNativeName` (WebHost). An app older than the flag says **no name** and plays the line as
  before — never a wedged or silent line. So this reaches his phone only after an Xcode rebuild.
- **Swift (`CoachAudioService`):** one `AVSpeechSynthesizer` (`sayName` → `afterName`, a generation and an
  utterance check, a 2.5 s watchdog, `cancelName` on stop / a new page clip / a readout). Three ways in:
  the page's `"sayName"` (answers `__interunCoachNameDone(token)`, then releases the session 1.5 s later if the page
  sends no line, so music is never left ducked over silence); the locked-phone schedule's per-cue `say`
  (`play(_ cue:)` says it, then the file); the wrist's cue map `name` + `nameFiles` (persisted with the map under
  `interun_coach_name_v1`, for a wrist run that wakes the app with no page). `tick()` and `playWatchCue` hold back
  while a name is being said. The page fills `say` / `nameFiles` from `coachNameForId` (empty unless the flag is set).
- **Not done / open:** not heard on a real run or on hardware (it compiles for the simulator); the watch's own live
  fallback voice (`WorkoutVoice`) does not add the name; no "how to say my name" field for names the voice
  mispronounces.
- `test/coach-runner-name.test.ts` (12): the engine rules, the page lifted from the build and driven (name then line,
  the watchdog, off / no name / network-only voice, a newer line winning, the app without and with the flag), the
  schedule and cue-map wiring, Swift held by source, the switch on screen and wired. Re-broken: the voice filter, the
  name regex, the app's flag check, the newer-line check, Swift's tick guard — 6 of 12 failed; files copied back.
