# VIDEOS.md — the brief for Inte-Run's demonstration videos

The prompt Adam pastes into ChatGPT to make a short demonstration video for every warm-up drill,
after-run stretch and strength exercise in the app — 77 clips — and, below the prompt, the map a later
session uses to put the finished clips into the app. `DESIGN.md` is the same kind of brief, for screens.
Written 2026-11-20.

## What to do (Adam)

**Use the video page:** https://padder1980.github.io/Inte-Run/make-videos/ (built from this file by
`tools/make-video-prompts.ts`). ChatGPT could not make the videos (30 November 2026: "connected Canva
account does not provide access to the advanced video feature"), and Claude cannot make video either. The
page has a separate, ready-to-paste prompt for each clip, for a video tool that starts from your two
reference pictures — Google Flow first (Runway or Kling also work) — plus what to check and the name to
save each clip under (its number, like `1.mp4`).

1. Have your two reference pictures (the performer; the room and kit). The page has prompts for them.
2. In Google Flow: Video → Ingredients, add both pictures, Landscape, 8 seconds.
3. Make the test clip (1, the goblet squat), check it against its cue, then the rest a few at a time.
4. Put the files in one folder and tell Claude: "My video clips are in Downloads/inte-run-videos. Please
   add them to the app." Each one then shows up in the app by itself.

The long prompt below is the original brief for ChatGPT, kept because the page is built from it.

## Before any clip goes into the app

- ⚠️ **Check every clip's technique against its App cue.** A demonstration with the wrong technique can
  injure a runner. The strength and stretch cues are the app's own words; the descriptions of the warm-up
  drills are new (the app only names the drills), so check those closely too.
- ⚠️ **ChatGPT may not be able to make real video at the moment.** OpenAI shut its Sora video tool down
  in 2026 (the app in April, the API in September), and we found nothing that has replaced it inside
  ChatGPT. The prompt tells ChatGPT to say so rather than stitch still pictures together. If it says it
  can't, ask Claude to adapt this brief for a video tool that can.
- **The same performer and room in every clip is hard for AI video.** Reject any clip where the
  performer, the room or the kit has drifted, and ask for a redo.
- **No other brands:** check shoes, clothes, kit and the corners of the picture (some tools stamp their
  own watermark). A clip carrying another company's mark can't go into the app.
- **77 clips is a lot** — expect it to take several sittings.
- The performer is described once, in the prompt's "Performer" paragraph. Change that paragraph before
  pasting if you'd like someone different.

---

✂ ---- PROMPT START — copy from the next line ----

# Inte-Run demonstration videos — the brief

You're making short demonstration videos for **Inte-Run** ("The Intelligent Training Companion"), my
running-coach app. Each clip shows one warm-up drill, stretch or strength exercise, done with correct
technique, so a runner can copy it. The clips will sit inside the app, so together they must look like
one matching set: the same performer, room, camera and light in every clip, with Inte-Run's branding and
nobody else's. There are 77 clips in all.

## The rules that matter most

1. **Real video only.** Every clip must be genuine video with real, continuous motion. Never still images
   stitched together, never stop-motion, never a slideshow, never a still picture with a zoom or pan, and
   never frames drawn or assembled with code. If you can't make genuine video here, tell me in one line,
   make the two reference images (step 1), and stop. Don't fake it.
2. **Correct technique comes first.** A wrong demonstration can injure a runner. Follow each clip's
   **Show** and **App cue** lines exactly, and keep out everything in its **Avoid** line. If you can't
   show a movement correctly, tell me rather than guess. I'll check every clip before it goes into the
   app.
3. **One look.** Make the reference images first and build every clip from them, so the performer, room,
   camera and light never change.
4. **Inte-Run branding only.** No other brand's logo, name, stripes or marks anywhere, and no text in the
   video.
5. **Be straight with me.** If something here isn't possible — real video, the square shape, the length,
   no sound, the logo — say so plainly rather than working around it quietly.

## Step 1 — make two reference images first

- **Image A — the performer.** The performer described below, standing relaxed and tall in the full
  kit, shown twice side by side: facing the camera, and side-on facing right. Whole body, head to toe, in
  the room and its light.
- **Image B — the room and kit.** The empty room seen from the side-on camera position, with every piece
  of kit from the kit list lined up neatly along the back wall, so the kit's look is fixed too.

Build every clip from these two images. If your video tool can start from an image, first make a
start-frame still for each clip — the performer in that clip's start position, in the room, from that
clip's camera angle, matching Images A and B — and animate that. If it can also take an end frame, give it
the same still, so the clip loops.

## Step 2 — make ONE test clip, then stop

Make clip 1, `strength/goblet-squat.mp4`, from the reference images. Show me Image A, Image B and clip 1,
then **stop and wait**. Don't make any other clip until I reply **"Approved"**. If I ask for changes,
change the reference images or the clip and show me again.

## Step 3 — after I reply "Approved"

- Make clips 2 to 77 in number order, up to five per reply, each with its exact file name.
- After each batch, write one line saying what you made and what comes next, for example: "Done 6 of 77 —
  next: 7 to 11."
- If I write "Redo" with a file name and a reason, remake just that clip.
- At the end, put every clip into one folder called `inte-run-demo-videos` with three subfolders —
  `warm-up` (drills before a run), `stretches` (after a run) and `strength` — and give me one .zip file. If
  you can't make folders or a zip, give me each file with its exact name and I'll sort them.

## The look — the same in every clip

**The feel.** Premium but calm: clean space, soft light, one confident teal colour, unhurried movement.
Trustworthy coaching, not a loud gym advert.

**Inte-Run colours.** Teal `#0c7b70` (the brand colour) · ink `#14201b` (near-black green) · pale
grey-green `#eef1f1` · light grey `#dbe1e0` · white `#ffffff`. The logo's own teal runs from `#16b7a4` to
`#0a6f64`.

**Performer.** One adult runner: a woman of about 30 with a lean, athletic runner's build (fit, not a
bodybuilder) and dark brown hair tied back in a low bun. Calm and focused, with a neutral face. The
performer doesn't talk and doesn't look at the camera. The same face, hair, body and kit in every clip.

**Clothing.**
- A fitted, plain, short-sleeved running T-shirt in Inte-Run teal (`#0c7b70`).
- Fitted 7/8-length running tights in ink (`#14201b`), ending just above the ankle so the ankles and
  heels stay visible.
- Plain white running shoes and plain white ankle socks: no logos, stripes, swooshes, contrast panels or
  brand-shaped details.
- Nothing else: no watch or fitness tracker, jewellery, headphones, hat, phone, or anything with a brand
  on it. A plain dark hair tie.
- **The logo:** if I've attached the Inte-Run logo, put a small copy (about 6 cm across) on the left
  chest of the T-shirt, exactly as in my image — but only if you can keep it exact and steady in every
  frame. Otherwise, and if no logo is attached, keep the T-shirt plain. A wrong or wobbly logo is worse
  than none. Never put a logo anywhere else, and never invent one.

**Room.** A bright, calm, minimal indoor training studio.
- Back wall: smooth and matte, painted pale grey-green (`#eef1f1`).
- Floor: smooth, matte, light-grey rubber flooring (about `#dbe1e0`), clean, with no lines or markings.
- Where the wall meets the floor: a slim teal skirting band (`#0c7b70`, about 10 cm high) — the room's
  only decoration.
- No windows, mirrors, posters, clocks, signs, plants, screens or writing anywhere.
- The wall is long (about 30 m) with clear floor in front of it, so the travelling drills have room.
- Only the kit a clip needs is in shot; otherwise the room is empty.

**Kit** — all plain and matte, with no logos, brand names, writing or numbers:
- a free-standing wall panel about 2 m tall and 1 m wide, painted the same pale grey-green as the wall —
  used whenever a clip says "wall panel"
- an exercise mat in mid stone-grey (about `#b9c4c0`)
- a low step about 15 cm high, a box about 40 cm high, and three small blocks about 10 cm high, all in
  plain light plywood
- a flat bench with ink-coloured (`#14201b`) upholstery
- a pair of matte black dumbbells and one matte black kettlebell
- a barbell with matte black full-size plates, so the bar sits at mid-shin height even when the load is light
- a matte black power rack with a pull-up bar across the top and safety arms
- a teal (`#0c7b70`) resistance band with a plain black handle at each end
- a light grey Swiss ball
- three low mini hurdles, about 15 cm high, in teal

**Light and colour.** Soft, even, diffused daylight-balanced light (about 5,500 K) from the front and
slightly above, like a large softbox, with gentle soft shadows. No harsh shadows, coloured lights, glow,
haze or lens flare. Photorealistic live-action video with natural, true-to-life colour, bright and clean,
the whole body in sharp focus. No filters, film grain, vignette, colour grading, background blur,
animation, CGI or illustration style.

**Camera.**
- A fixed camera on a tripod: no handheld shake, no zoom, no pan, no cuts. The one exception is a clip
  marked "tracking", where the camera glides alongside at the performer's speed — same height, same
  distance — so the performer stays in the middle of the frame.
- A natural-looking lens (about 50 mm full-frame equivalent): no wide-angle distortion.
- Height: level with the performer's hips in that position — about 1 m when standing, lower when
  kneeling, about 40 cm off the floor when lying on the mat — so the body is seen level, not from above.
- Framing: the whole body and all the kit in frame for the whole clip, including raised arms and the top
  of every jump, with about 10% clear space on every side.
- Angles, named in each clip:
  - **side-on:** an exact side view, the performer facing the right of the frame (travelling clips move
    left to right);
  - **front-on:** the performer faces the camera;
  - **three-quarter:** halfway between the two, the performer turned 45° toward the right of the frame.
- One-sided exercises work the performer's **right** side. In side-on clips that is the side nearest the
  camera.

**Movement.**
- Real-time speed, smooth and controlled, like a good coach demonstrating.
- Strength reps: about 2 seconds down, a brief pause, about 1 second up. Two or three reps unless the
  clip says otherwise. Swings, carries and jumps move at their own natural speed instead.
- Holds: completely still apart from calm breathing.
- Stretches: ease in, hold still, ease out. Never bounce.
- Drills and jumps: real speed, light and springy.
- **Light-to-moderate weights everywhere.** The same clips are shown to runners aged 12–17, so no clip
  should look like a heavy or all-out lift.

## The technical spec — so the clips drop straight into the app

The app shows each demonstration in a square white frame, scaled to fit (never cropped), playing on a
loop with the sound off, in both light and dark mode. That's why the set is light.

| | |
|---|---|
| File | MP4 (H.264 video), one file per clip |
| Shape | Square 1:1, 1080 × 1080. If your tool can't make square, use 1920 × 1080 or 1080 × 1920 and keep the performer and all kit inside the centre square of the frame, so it can be cropped to square without cutting anything off |
| Length | 6 to 10 seconds |
| Loop | One continuous take that starts and ends in the same position, so it loops without a jump (travelling clips: the same point in the stride). No cuts, fades or titles |
| Speed | Real time. No slow motion and no speed ramps |
| Frame rate | Steady, 24 to 30 frames a second |
| Sound | None — no music, voice or sound effects. If your tool always adds sound, tell me and I'll remove it |
| On screen | No text, captions, counters, arrows or graphics. No watermark you can avoid; tell me if your tool adds one |

## The clips

Each clip gives its number, file name and the name the app uses, then:
- **Camera** and **Kit**;
- **Show** — what happens in the clip;
- **App cue** — the app's own words beside the video; the clip must match them;
- **Avoid** — faults that must not appear.

### The test clip — make this first (folder `strength`)

**1 · `strength/goblet-squat.mp4` — Goblet / bodyweight squat**
- Camera: side-on. Kit: one dumbbell.
- Show: Feet about shoulder-width apart, toes turned out a little, the dumbbell held upright against the chest with both hands cupping its top end. Sit the hips back and down between the heels until the thighs are about level with the floor — chest tall, back straight, heels flat, knees travelling forward in line with the toes — then drive up through the heels, whole foot flat on the floor, to stand tall. Three reps.
- App cue: "Sit your hips back and down, knees tracking over your toes, chest tall. Drive up through your heels."
- Avoid: heels lifting; the back rounding; the chest dropping forward; the knees falling inward; bouncing at the bottom.

### Warm-up drills — folder `warm-up`

Done before a run. The app lists them under "Mobilise" with this line: "Move through a comfortable range —
this is rehearsal and a check on how you feel today, not stretching. Never force it, and never bounce at
the end of the range." Show them relaxed and rhythmic, not as a workout. The app gives each drill as a
name and an amount, shown here as **App shows**.

**2 · `warm-up/ankle-rocks.mp4` — Ankle rocks**
- App shows: "Ankle rocks, 8–12 each side"
- Camera: side-on. Kit: wall panel.
- Show: Standing in a short split stance facing the wall panel, right foot forward, fingertips resting on the panel for balance. Keeping the front heel flat on the floor, rock the front knee gently forward over the toes as far as is comfortable, then back. Smooth and rhythmic, about one rock a second, six to eight rocks.
- Avoid: the front heel lifting; bouncing at the end of the range; the whole body lunging instead of the knee moving.

**3 · `warm-up/leg-swings-front-to-back.mp4` — Leg swings front-to-back**
- App shows: "Leg swings front-to-back, 8–12 each side"
- Camera: side-on. Kit: wall panel.
- Show: Standing tall with the wall panel on the far side from the camera, left hand resting on it, standing knee soft. Swing the right leg forward and back from the hip like a pendulum, starting small and growing to a comfortable range. The torso stays tall and still. Six to eight swings.
- Avoid: leaning or twisting the torso; arching the lower back on the back swing; kicking or flinging the leg at the end of the swing.

**4 · `warm-up/leg-swings-side-to-side.mp4` — Leg swings side-to-side**
- App shows: "Leg swings side-to-side, 8–12 each side"
- Camera: front-on. Kit: wall panel.
- Show: Facing the camera with the wall panel beside the left hip, left hand resting on it, standing knee soft. Swing the right leg across in front of the standing leg and then out to the side, like a pendulum, starting small and growing to a comfortable range. The hips and shoulders stay square to the camera. Six to eight swings.
- Avoid: twisting the hips or torso to make the swing bigger; leaning; flinging the leg.

**5 · `warm-up/walking-lunge-with-a-reach.mp4` — Walking lunge with a reach**
- App shows: "Walking lunge with a reach, 5–8 each side"
- Camera: side-on, tracking. Kit: none.
- Show: Moving left to right, take a long step into a lunge and lower until the back knee is just above the floor, front knee over the front foot, torso tall. At the bottom, reach both arms straight up overhead. Lower the arms while stepping the back leg through into the next lunge. Alternate legs, three or four lunges.
- Avoid: the back knee banging the floor; leaning forward; the front knee falling inward; short, choppy steps.

**6 · `warm-up/a-march.mp4` — A-march**
- App shows: "Marching on the spot or A-march, 2 × 15–20 m"
- Camera: side-on, tracking. Kit: none.
- Show: Marching slowly forward, tall. Drive one knee up to hip height with the toes pulled up toward the shin while the opposite arm swings forward, elbow bent at about 90°; the standing leg stays tall, up on the ball of the foot. Step the foot down under the hips and switch. A steady rhythm of about two steps a second.
- Avoid: leaning back; the knee stopping below hip height; the foot landing out in front of the body; floppy toes.

**7 · `warm-up/a-skip.mp4` — A-skip**
- App shows: "A-skip, 2 × 15–20 m"
- Camera: side-on, tracking. Kit: none.
- Show: The A-march with a skip: a small, light hop on the standing leg each time the other knee drives up to hip height, toes pulled up. That foot then strikes down actively under the hips while the opposite arm drives in a running action. Light, rhythmic and tall, travelling slowly forward.
- Avoid: big bounding hops; leaning back; landing on the heel or out in front of the body.

**8 · `warm-up/strides.mp4` — Strides**
- App says: "A stride is a smooth build, not a sprint."
- Camera: side-on, tracking. Kit: none.
- Show: From an easy jog, build speed smoothly over about four seconds to fast, relaxed running — quick, but well short of a sprint — hold it for a couple of seconds, then ease back down to a jog. Tall posture, quick light steps landing under the body, relaxed shoulders, hands and face, arms swinging forward and back.
- Avoid: an all-out sprint; a strained face or clenched fists; reaching out with long strides; leaning back.

**9 · `warm-up/high-knees.mp4` — High knees**
- App shows: "High knees, 2 × 10–20 m"
- Camera: side-on, tracking. Kit: none.
- Show: Quick, light running steps travelling slowly forward, each knee driving up to about hip height, each foot landing on its ball under the hips, posture tall, arms pumping in a running action.
- Avoid: leaning back; landing on the heels; the knees staying well below hip height; stamping.

**10 · `warm-up/heel-recovery-ankling.mp4` — Heel recovery / ankling**
- App shows: "Heel recovery / ankling, 2 × 15–20 m"
- Camera: side-on, tracking. Kit: none.
- Show: Short, quick steps travelling slowly forward, posture tall, arms in a relaxed running action. Each foot lifts only a little: the heel comes up under the hips to about the height of the other ankle, then the foot comes back down onto its ball, under the body. Quick and light, with springy ankles.
- Avoid: big kicks of the heel up toward the bottom; long strides; landing on the heels; bending forward at the waist.

### Stretches after a run — folder `stretches`

The app offers these after a run: "Optional, and it is fine to skip. A few minutes of easing out while you
are still warm — it is about range of movement and coming down from the run, nothing more than that."
Each clip takes about 8 seconds: ease into the stretch over about 2 seconds, hold it completely still with
slow, calm breathing for about 4 seconds, then ease back out to the start position over about 2 seconds,
so it loops. One-sided stretches show the right side.

**11 · `stretches/standing-quad-stretch.mp4` — Standing quad stretch**
- Camera: side-on. Kit: wall panel.
- Show: Standing tall facing the wall panel, left hand on it. Bend the right knee, take the right ankle in the right hand behind, and ease the heel toward the bottom — knees side by side, hips square, pelvis slightly tucked, torso tall. Hold, then ease out.
- App cue: "Hold a wall, take your ankle behind you and keep your knees together and your hips square."
- Avoid: the bent knee drifting forward or out to the side; arching the lower back; leaning forward; yanking the foot.

**12 · `stretches/standing-hamstring-stretch.mp4` — Standing hamstring stretch**
- Camera: side-on. Kit: low step.
- Show: The right heel on the low step in front, toes pointing up, the right leg straight but not locked, the standing knee soft, hands on the hips. Hinge forward from the hips with a long, flat back until a stretch is felt at the back of the thigh. Hold, then come back up.
- App cue: "Heel on a low step, leg straight, hinge forward from the hips with a flat back."
- Avoid: rounding the back; reaching down for the toes; bending the front knee a lot; bouncing.

**13 · `stretches/calf-stretch-against-a-wall.mp4` — Calf stretch against a wall**
- Camera: side-on. Kit: wall panel.
- Show: Facing the wall panel with both hands on it at shoulder height. The right leg is back — straight, heel pressed down, toes pointing forward — and the left knee is bent in front. Ease the hips toward the panel and hold. Then bend the back knee slightly, keeping that heel down, and hold again. Ease out. This one runs about 10 seconds.
- App cue: "Back leg straight, heel pressed down, hips forward. Then bend that knee slightly to reach lower down."
- Avoid: the back heel lifting; the back foot turning out; arching the lower back.

**14 · `stretches/kneeling-hip-flexor-stretch.mp4` — Kneeling hip flexor stretch**
- Camera: side-on. Kit: mat.
- Show: Half-kneeling on the mat: right knee down, left foot flat in front with the left knee over the ankle, hands on the hips, torso tall. Tuck the tailbone under, flattening the lower back, and ease the hips a little forward while staying tall. Hold, then ease back.
- App cue: "Half-kneeling, tuck your tailbone under and ease your hips forward. Stay tall rather than leaning."
- Avoid: leaning the torso forward; arching the lower back; lunging far forward; the front knee falling inward.

**15 · `stretches/figure-four-glute-stretch.mp4` — Figure-four glute stretch**
- Camera: three-quarter from beyond the feet, on the performer's right, about 60 cm off the floor — so the crossed shin, the other thigh and the hands are all in view (from exactly side-on the crossed knee points into the lens and hides them). Kit: mat.
- Show: Lying on the back on the mat, head toward the left of the frame, knees bent, feet flat. Cross the right ankle over the left thigh just above the knee, thread the hands behind the left thigh, and gently draw that thigh toward the chest. Head and shoulders stay relaxed on the mat. Hold, then lower back to the start.
- App cue: "On your back, ankle across the opposite thigh, and draw that thigh towards your chest."
- Avoid: pulling on the knee or shin; lifting the head and shoulders; twisting the hips.

**16 · `stretches/childs-pose.mp4` — Child's pose**
- Camera: side-on. Kit: mat.
- Show: From hands and knees on the mat, sit the hips back toward the heels with the arms long in front, palms on the mat, forehead resting toward the mat, back long and relaxed. Hold with slow, visible breathing, then come back up to hands and knees.
- App cue: "Sit back onto your heels, arms long in front, and let your breathing slow down."
- Avoid: forcing the hips down; shrugging the shoulders up to the ears.

### Strength — folder `strength`

Grouped as the app groups them. Light-to-moderate weights throughout.

#### Squat

**17 · `strength/step-up.mp4` — Step-up**
- Camera: side-on. Kit: low step.
- Show: Right foot flat on the low step. Drive through that foot to stand tall on the step, bringing the left foot up beside it, then lower the left foot back to the floor slowly, under control. The right foot stays on the step for all three reps.
- App cue: "Drive through the top foot to stand tall, then lower with control. Start with a low step."
- Avoid: pushing off with the bottom foot; the knee falling inward; leaning far forward; dropping down.

**18 · `strength/box-squat.mp4` — Box squat**
- Camera: side-on. Kit: box, just behind the performer.
- Show: Feet shoulder-width, arms reaching forward for balance. Sit back onto the box under control, pause for a moment while staying braced — no slumping or rocking — then drive back up to standing.
- App cue: "Sit back onto the box under control, pause briefly without relaxing, then drive back up."
- Avoid: dropping onto the box; rocking back to get up; relaxing on the box.

**19 · `strength/front-rack-squat.mp4` — Front-rack squat**
- Camera: side-on. Kit: barbell, light load.
- Show: The barbell resting across the front of the shoulders, fingertips under the bar, elbows high and pointing forward. Sit straight down, the hips dropping between the heels, with an upright torso until the thighs are about level with the floor, then stand.
- App cue: "Weight held at the shoulders keeps you upright — sit down between your hips rather than back."
- Avoid: the elbows dropping; the torso tipping forward; heels lifting.

**20 · `strength/step-down.mp4` — Step-down**
- Camera: three-quarter, so the standing knee and both hips are in view. Kit: low step.
- Show: Standing tall on the low step on the right leg, the left foot (the free, "trailing" foot) hovering just off the front edge. Slowly bend the right knee and hip to lower the left heel until it lightly touches the floor in front — about three seconds down — then straighten the right leg to rise again. No weight goes onto the left foot. Two reps.
- App cue: "Lower the trailing foot to the floor slowly, controlling the knee — the lowering is the exercise, not the step itself."
- Avoid: dropping down; pushing off the floor with the lowering foot; the standing knee falling inward; the hips tilting.

**21 · `strength/pistol-squat.mp4` — Pistol squat**
- Camera: side-on. Kit: box, just behind the performer as a target.
- Show: Standing on the right leg, the left leg held straight out in front just off the floor, arms reaching forward. Sit down slowly on the right leg as far as control allows, lightly touching the box, then stand back up on the same leg. Two reps.
- App cue: "One leg extended in front, sit the standing leg down as far as control allows. Use a box under the hips at first."
- Avoid: the standing knee falling inward; the heel lifting; dropping onto the box; using momentum.

#### Hinge

**22 · `strength/romanian-deadlift.mp4` — Romanian deadlift**
- Camera: side-on. Kit: pair of dumbbells.
- Show: Standing tall with a dumbbell in each hand in front of the thighs, feet hip-width, knees soft. Push the hips back with a flat back, the dumbbells sliding close down the front of the legs to about mid-shin, until the hamstrings are stretched; then drive the hips forward to stand tall.
- App cue: "Soft knees, push your hips back with a flat back until you feel the hamstrings, then stand tall."
- Avoid: rounding the back; bending the knees into a squat; the weights drifting away from the legs; leaning back at the top.

**23 · `strength/single-leg-rdl.mp4` — Single-leg RDL**
- Camera: side-on. Kit: none.
- Show: Standing on the right leg with a soft knee, arms hanging. Hinge forward from the hip as the left leg reaches straight back for balance — back flat, hips level — until the torso and back leg are close to level with the floor, or as far as control allows. Return slowly. Two slow reps.
- App cue: "Hinge forward on one leg as the other reaches back for balance. A slower tempo matters more than the range."
- Avoid: the hips twisting open; rounding the back; the standing knee locking or bending a lot; rushing.

**24 · `strength/kettlebell-deadlift.mp4` — Kettlebell deadlift**
- Camera: side-on. Kit: one kettlebell.
- Show: Feet hip-width with the kettlebell on the floor between them, level with the middle of the feet. Hinge — hips back, knees bending as much as needed to reach the handle with a flat back — and grip it with both hands, shoulders over the bell. Brace and stand tall by driving the floor away, then hinge to set it back down.
- App cue: "Weight between your feet, hinge to grip it with a flat back, then stand by driving the floor away."
- Avoid: rounding the back; lifting with the arms; squatting it up with the hips low; leaning back at the top.

**25 · `strength/barbell-deadlift.mp4` — Barbell deadlift**
- Camera: side-on. Kit: barbell, moderate load.
- Show: The bar, on full-size plates, on the floor over the middle of the feet. Bend the knees until the shins touch the bar — hips above the knees, shoulders over the bar, back flat, chest up — and grip it just outside the knees. Brace, then stand by pushing the floor away, the bar staying close to the legs all the way; lower it the same way under control. Two reps.
- App cue: "Bar close to the shins, brace before you pull, and stand by pushing the floor away rather than yanking the bar."
- Avoid: rounding the back; jerking the bar; the bar drifting forward; leaning back at the top.

**26 · `strength/good-morning.mp4` — Good morning**
- Camera: side-on. Kit: none — hands behind the head.
- Show: Standing tall, feet hip-width, knees soft, fingertips lightly behind the head with the elbows wide. Hinge the hips back with a flat back until the torso is roughly 45° forward — a small range — then stand tall. Slow.
- App cue: "Hips hinge back while the bar (or your hands, behind your head) stays over them. Small range, strict form."
- Avoid: rounding the back; pulling on the neck; going too low; bending the knees into a squat.

**27 · `strength/kettlebell-swing.mp4` — Kettlebell swing**
- Camera: side-on. Kit: one kettlebell.
- Show: Feet a little wider than the hips. Hike the kettlebell back between the thighs with a flat back, then snap the hips forward to stand tall so the bell floats up to about chest height on straight, relaxed arms; let it fall back into the next hinge. Three or four continuous swings at natural swing speed, with no pauses (the slow strength-rep tempo doesn't apply), starting and ending at the same point.
- App cue: "Power comes from snapping the hips forward, not lifting with the arms. The kettlebell floats — you don't muscle it up."
- Avoid: squatting instead of hinging; lifting with the arms or shoulders; leaning back at the top; the bell rising above shoulder height; rounding the back.

**28 · `strength/hip-thrust.mp4` — Hip thrust**
- Camera: side-on. Kit: bench.
- Show: Shoulder blades resting on the long edge of the bench, feet flat about hip-width apart, knees bent, hands resting on the hips. Drive the hips up by squeezing the glutes until the body is level from shoulders to knees, shins upright, chin tucked; pause; lower under control.
- App cue: "Shoulders on the bench, drive the hips up by squeezing the glutes, not by arching the lower back."
- Avoid: arching the lower back at the top; pushing through the toes; the head tipping back.

#### Single leg

**29 · `strength/split-squat.mp4` — Split squat**
- Camera: side-on. Kit: pair of dumbbells, light.
- Show: Feet split front to back about a stride apart, right foot in front, back heel raised, a light dumbbell in each hand at the sides. Lower straight down until the back knee is just above the floor, the front knee over the front foot, torso tall; push back up through the front foot. The feet stay put for all three reps.
- App cue: "Feet split front-to-back. Lower straight down, front knee over the foot; push back up."
- Avoid: leaning forward; the front heel lifting; the front knee falling inward; the back knee banging the floor.

**30 · `strength/reverse-lunge.mp4` — Reverse lunge**
- Camera: side-on. Kit: none — hands on the hips.
- Show: Standing tall, hands on the hips. Step the left foot back and lower the back knee toward the floor, the right knee over the right foot, torso tall; push through the right heel to return to standing with the feet together. Three reps on the same side.
- App cue: "Step back and lower the back knee toward the floor; push through the front heel to return."
- Avoid: leaning forward; the front knee falling inward; the back knee banging the floor; wobbling side to side.

**31 · `strength/walking-lunge.mp4` — Walking lunge**
- Camera: side-on, tracking. Kit: none — hands on the hips.
- Show: Moving left to right: step forward into a lunge, lower the back knee to just above the floor, then bring the back leg straight through into the next lunge without stopping to stand in between. Alternate legs, three or four lunges, torso tall.
- App cue: "Step forward into a lunge, then bring the back leg through to the next step rather than returning to standing."
- Avoid: short, choppy steps; leaning forward; the knees falling inward; the back knee banging the floor.

**32 · `strength/lateral-lunge.mp4` — Lateral lunge**
- Camera: front-on. Kit: none — hands clasped at the chest.
- Show: Standing tall facing the camera. Step the right foot directly out to the side and sit the hips back over that foot — right knee bending in line with the toes, left leg straight, both feet flat and pointing forward, chest up — then push back to standing. Three reps to the right.
- App cue: "Step directly sideways and sit the hips over that foot, keeping the other leg straight. A plane running rarely uses, and worth training anyway."
- Avoid: the knee falling inward; the heel lifting; rounding the back; the feet turning out.

**33 · `strength/deficit-reverse-lunge.mp4` — Deficit reverse lunge**
- Camera: side-on. Kit: low step; pair of dumbbells, light.
- Show: Standing on the low step, a light dumbbell in each hand. Step the left foot back and down to the floor behind the step and lower the back knee toward the floor, only as far as the torso stays tall and the front heel stays flat, while the right foot stays on the step with the knee over the foot. Drive through the right foot to return to standing on the step.
- App cue: "Standing on a low step, the back leg reaches further down than the floor allows — more range, same control."
- Avoid: losing balance; the front heel lifting; leaning forward; dropping into the bottom.

#### Glutes

**34 · `strength/clamshell.mp4` — Clamshell**
- Camera: front-on — lying on the side, facing the camera. Kit: mat.
- Show: Lying on the left side on the mat, head resting on the left arm, hips and knees bent with the knees at about 90°, heels together and in line with the back, hips stacked. Keeping the feet together and the hips still, lift the top knee to open the legs like a clamshell, then lower it slowly. Four reps.
- App cue: "On your side, knees bent, lift the top knee while keeping your feet together and hips still."
- Avoid: the top hip rolling backward; the feet coming apart; rushing.

**35 · `strength/glute-bridge.mp4` — Glute bridge**
- Camera: side-on. Kit: mat.
- Show: Lying on the back on the mat, head toward the left of the frame, knees bent, feet flat and hip-width apart, arms by the sides. Drive the hips up by squeezing the glutes until shoulders, hips and knees form a straight line; pause at the top; lower slowly.
- App cue: "Drive your hips up by squeezing your glutes, pause at the top, lower slowly."
- Avoid: arching the lower back; rising onto the toes; the knees falling in or out.

**36 · `strength/single-leg-glute-bridge.mp4` — Single-leg glute bridge**
- Camera: three-quarter from beyond the feet, low — so both hips are in view (the hip that drops is the far one, which side-on would hide). Kit: mat.
- Show: As the glute bridge, with the right foot planted and the left leg held out straight, its thigh level with the right thigh. Drive up through the right foot until shoulders, hips and knee form a straight line, hips level; pause; lower slowly.
- App cue: "One foot planted, the other leg extended. Drive up without letting the hips tilt toward the lifted side."
- Avoid: the hips dropping or tilting toward the lifted leg; arching the lower back; pushing through the toes.

**37 · `strength/fire-hydrant.mp4` — Fire hydrant**
- Camera: front-on — on hands and knees, head toward the camera. Kit: mat.
- Show: On hands and knees, hands under the shoulders, knees under the hips, back flat, head neutral. Keeping the knee bent at 90°, lift the right knee out to the side to about hip height without rotating the hips or spine, then lower it under control. Four reps.
- App cue: "On hands and knees, lift the bent knee out to the side without rotating the hips or spine."
- Avoid: leaning onto the other side; the pelvis twisting; the back arching or sagging.

#### Calf

**38 · `strength/calf-raise.mp4` — Calf raise**
- Camera: side-on. Kit: none.
- Show: Standing tall, feet hip-width, arms relaxed. Rise onto the balls of the feet as high as possible, pause at the top, lower slowly under control — about one second up, a one-second pause, two seconds down.
- App cue: "Rise onto the balls of your feet, pause at the top, lower slowly under control."
- Avoid: rolling out toward the little toes; bouncing; bending the knees; leaning forward.

**39 · `strength/bent-knee-calf-raise.mp4` — Bent-knee calf raise**
- Camera: side-on. Kit: wall panel, fingertips only.
- Show: Standing facing the wall panel with fingertips resting on it, feet hip-width, knees slightly bent. Keeping the knees at the same bend, rise onto the balls of the feet, pause, lower slowly.
- App cue: "Same as a calf raise but with knees slightly bent, to reach the deeper soleus muscle."
- Avoid: the knees straightening on the way up; leaning on the panel; bouncing.

**40 · `strength/seated-calf-raise.mp4` — Seated calf raise**
- Camera: side-on. Kit: bench; pair of dumbbells.
- Show: Sitting tall on the end of the bench, knees bent at 90°, feet flat, a dumbbell resting on each thigh just above the knee and steadied with the hands. Press through the balls of the feet to lift the heels as high as possible, pause, lower slowly.
- App cue: "Knees bent at 90°, weight on the thighs. Press through the balls of the feet, full range, slow down."
- Avoid: bouncing; a short range; leaning back.

**41 · `strength/single-leg-calf-raise.mp4` — Single-leg calf raise**
- Camera: side-on. Kit: low step; wall panel, fingertips only.
- Show: The ball of the right foot on the edge of the low step, the heel hanging below it, the left foot lifted behind, fingertips resting on the wall panel for balance. Rise fully onto the toes, then lower slowly until the heel drops below the step.
- App cue: "One foot on the step, heel dropping below it, then rise fully onto the toes. Hold the wall if balance is the limiter, not the calf."
- Avoid: bending the knee; bouncing at the bottom; rushing; leaning on the panel.

**42 · `strength/loaded-calf-raise.mp4` — Loaded calf raise**
- Camera: side-on. Kit: pair of dumbbells.
- Show: Standing tall, a dumbbell in each hand at the sides. Rise onto the balls of the feet as high as possible, pause, lower slowly — the same full range as without weight, just slower.
- App cue: "Added weight, same full range as a bodyweight raise. The load should slow the tempo, not shorten the movement."
- Avoid: a shorter range than without weight; bouncing; leaning.

#### Plank

**43 · `strength/plank.mp4` — Plank**
- Camera: side-on. Kit: mat.
- Show: Forearms on the mat with the elbows under the shoulders, legs straight, up on the toes, one straight line from head to heels, abs and glutes braced. Hold completely still with steady breathing for the whole clip.
- App cue: "Straight line from head to heels. Brace your abs and glutes; don't let the hips sag."
- Avoid: the hips sagging; the hips piking up; the head dropping; holding the breath.

**44 · `strength/side-plank.mp4` — Side plank**
- Camera: front-on — facing the camera. Kit: mat.
- Show: On the right side, right forearm on the mat with the elbow under the shoulder, feet stacked, left hand on the hip. Lift the hips so shoulders, hips and feet form one straight line, and hold steady for the whole clip.
- App cue: "Stack the shoulders and hips. Lift the bottom hip rather than resting on it."
- Avoid: the hips sagging; rolling forward or back; the shoulder shrugging up to the ear.

**45 · `strength/side-plank-leg-raise.mp4` — Side plank with leg raise**
- Camera: front-on — facing the camera. Kit: mat.
- Show: Holding the side plank on the right forearm, as above, lift the top leg a little and lower it, three times, without the hips dropping.
- App cue: "Hold the side plank, then lift the top leg without dropping the hips. The hips staying level is the point, not the leg height."
- Avoid: the hips dropping or rolling; lifting the leg high at the cost of the hips.

**46 · `strength/swiss-ball-plank.mp4` — Swiss ball plank**
- Camera: side-on. Kit: Swiss ball.
- Show: Forearms on top of the Swiss ball, hands lightly together, legs straight, up on the toes, one straight line from head to heels. Hold steady, with the ball still, for the whole clip.
- App cue: "Forearms on the ball rather than the floor — the instability makes the same brace much harder to hold."
- Avoid: the hips sagging or piking; the ball rolling around.

#### Core

**47 · `strength/dead-bug.mp4` — Dead bug**
- Camera: side-on. Kit: mat.
- Show: Lying on the back, head toward the left of the frame, arms pointing straight up at the ceiling, hips and knees bent at 90° with the shins level, lower back pressed into the mat. Slowly lower the left arm back overhead and straighten the right leg out toward the floor, both stopping just above it; return; then the other arm and leg. Once each side.
- App cue: "On your back, slowly lower an opposite arm and leg while keeping your lower back pressed down."
- Avoid: the lower back arching off the mat; rushing; the leg dropping onto the floor.

**48 · `strength/bird-dog.mp4` — Bird-dog**
- Camera: side-on. Kit: mat.
- Show: On hands and knees, hands under the shoulders, knees under the hips, back flat. Reach the left arm forward and the right leg back until both are level with the body; pause; return; then the other arm and leg. Back flat and hips level throughout. Once each side.
- App cue: "On hands and knees, extend an opposite arm and leg, stay level, then switch sides."
- Avoid: the back arching; the hips rotating; the leg rising above hip height.

**49 · `strength/plank-shoulder-tap.mp4` — Plank shoulder tap**
- Camera: three-quarter. Kit: mat.
- Show: A high plank on the hands, hands under the shoulders, feet a little wider than the hips, body straight. Slowly lift one hand to tap the opposite shoulder and put it back, then the other hand. The hips stay level and still. Four taps.
- App cue: "In a plank, tap the opposite shoulder without letting the hips rock. Slow it down if they do."
- Avoid: the hips rocking side to side; the hips sagging or piking; rushing.

**50 · `strength/mountain-climber.mp4` — Mountain climber**
- Camera: side-on. Kit: mat.
- Show: A high plank on the hands, shoulders over the wrists. Drive one knee toward the chest and back, then the other, in a steady, controlled rhythm, hips low and steady. Six to eight drives.
- App cue: "Drive the knees toward the chest one at a time from a plank, keeping the hips low and steady."
- Avoid: the hips bouncing up; the shoulders drifting behind the hands; the feet slamming down.

**51 · `strength/hollow-hold.mp4` — Hollow hold**
- Camera: side-on. Kit: mat.
- Show: Lying on the back, lower back pressed firmly into the mat. Lift the shoulders and the straight legs about 10–15 cm off the mat — the legs no lower than the lower back can stay pressed down — arms reaching long past the hips, and hold steady for the whole clip.
- App cue: "On your back, lower back pressed to the floor, lift the shoulders and legs a few inches. Longer levers are harder — bend the knees to make it easier."
- Avoid: the lower back lifting off the mat; the chin poking forward; the legs raised high.

**52 · `strength/swiss-ball-stir-the-pot.mp4` — Swiss ball stir the pot**
- Camera: side-on. Kit: Swiss ball.
- Show: Forearms on the Swiss ball in a plank, body straight. Trace small, slow circles with the elbows so the ball moves in a small circle while the hips stay still. Two circles.
- App cue: "Forearms on the ball in a plank, then trace small circles with the elbows without the hips following."
- Avoid: the hips moving or sagging; big circles.

#### Rotation

**53 · `strength/russian-twist.mp4` — Russian twist**
- Camera: front-on. Kit: mat; one dumbbell, light.
- Show: Sitting on the mat, knees bent, feet lifted just off the floor, leaning back to about 45° with a long spine and an open chest, a light dumbbell held in both hands in front of the body. Rotate to bring the dumbbell beside one hip, then the other. Four twists.
- App cue: "Lean back to about 45°, feet lifted if you can, and rotate the weight from hip to hip without collapsing the chest."
- Avoid: rounding the back; the chest collapsing; only the arms moving.

**54 · `strength/woodchop.mp4` — Woodchop**
- Camera: front-on. Kit: one dumbbell, light.
- Show: Feet wider than the hips, one light dumbbell held in both hands high beside the right shoulder. Rotate and chop it diagonally down across the body to outside the left knee — driven by the hips and trunk, knees bending, the right foot pivoting — then return along the same path. Three reps.
- App cue: "Rotate from high on one side to low on the other, driven by the hips and trunk, not just the arms."
- Avoid: only the arms swinging; rounding the back; twisting the knee without pivoting the foot.

**55 · `strength/palof-press.mp4` — Palof press**
- Camera: three-quarter. Kit: resistance band anchored to the rack at chest height.
- Show: Standing side-on to the band's anchor, feet hip-width, knees soft, both hands holding one band handle at the middle of the chest. Press the hands straight out in front of the chest, hold for two seconds while resisting the band's pull to twist, then bring them back. The body stays square and still.
- App cue: "Band pulling you to rotate; press it straight out and resist the twist. The goal is to stay still, not to move."
- Avoid: the torso twisting toward the anchor; leaning away; shrugging.

#### Push

**56 · `strength/push-up.mp4` — Push-up (incline if needed)**
- Camera: side-on. Kit: mat.
- Show: Hands under the shoulders, body in one straight line from head to heels, up on the toes. Lower under control until the chest is just above the floor, elbows angled back about 45° from the body, then press away to straight arms.
- App cue: "Hands under shoulders, body in a straight line. Lower with control, then press away."
- Avoid: the hips sagging or piking; the elbows flaring straight out; the head dropping.

**57 · `strength/incline-push-up.mp4` — Incline push-up**
- Camera: side-on. Kit: bench.
- Show: Hands on the edge of the bench under the shoulders, body straight from head to heels. Lower the chest to the bench edge under control, then press away to straight arms.
- App cue: "Hands raised makes it easier. Work down to a lower surface as you get stronger."
- Avoid: the hips sagging or piking; the elbows flaring straight out; the head dropping.

**58 · `strength/dumbbell-shoulder-press.mp4` — Dumbbell shoulder press**
- Camera: side-on. Kit: pair of dumbbells.
- Show: Standing tall, feet hip-width, dumbbells at shoulder height, palms facing forward. Brace, press straight overhead until the arms are straight and the upper arms are beside the ears, then lower under control to the shoulders.
- App cue: "Press straight overhead without arching the lower back — brace the core to keep the ribs down."
- Avoid: arching the lower back; leaning back; the ribs flaring; pressing the weights forward.

**59 · `strength/kettlebell-shoulder-press.mp4` — Kettlebell shoulder press**
- Camera: side-on. Kit: one kettlebell.
- Show: The kettlebell held in the rack position at the right shoulder — handle in the hand, bell resting on the outside of the forearm, wrist straight, elbow tucked in. Press it straight overhead to a straight arm, staying tall, then lower it back to the rack.
- App cue: "Press from the rack position, staying tall through the press rather than leaning back."
- Avoid: leaning back or to the side; a bent wrist; the ribs flaring.

**60 · `strength/bench-press.mp4` — Bench press**
- Camera: side-on. Kit: bench inside the power rack, with the safety arms set just below the chest of someone lying on the bench, so the bar can touch the chest but would land on the arms if it slipped; barbell, light load.
- Show: Lying on the bench, eyes under the bar, feet planted flat, grip a little wider than the shoulders. With the bar held over the shoulders on straight arms, lower it under control to the lower chest, elbows about 45° from the body, then press it back up in a straight line.
- App cue: "Bar to the chest under control, drive it back up in a straight line. Feet planted, not floating."
- Avoid: bouncing the bar off the chest; the feet lifting; the hips lifting off the bench; the elbows flaring straight out.

**61 · `strength/overhead-press.mp4` — Overhead press**
- Camera: side-on. Kit: barbell, light load.
- Show: Standing tall, the bar resting at the front of the shoulders, hands just outside shoulder-width. Brace, then press the bar straight up past the face — the head moves back slightly to let it pass — finishing with the bar over the middle of the head and the head through between the arms. Lower to the shoulders under control.
- App cue: "Press the bar in a straight line past the face, finishing with the head through the arms, not behind them."
- Avoid: leaning back; pressing the bar forward in an arc; finishing with the head behind the arms; dipping the knees to drive it.

#### Pull

**62 · `strength/bent-over-row.mp4` — Bent-over row**
- Camera: side-on. Kit: pair of dumbbells.
- Show: Hinged forward to about 45° with a flat back and soft knees, dumbbells hanging under the shoulders. Pull the weights to the lower ribs by driving the elbows back, squeezing the shoulder blades together, then lower under control.
- App cue: "Hinge forward, flat back, and pull the weight to the ribs by driving the elbows back — not by shrugging the shoulders."
- Avoid: rounding the back; shrugging; standing up while pulling; jerking the weights.

**63 · `strength/single-arm-row.mp4` — Single-arm row**
- Camera: side-on. Kit: bench; one dumbbell.
- Show: Left knee and left hand on the bench, right foot on the floor, back flat and level, hips square. The dumbbell hangs in the right hand under the shoulder. Pull the elbow back past the ribs, then lower under control.
- App cue: "Support yourself with the free hand, keep the hips square, and pull the elbow back past the ribs."
- Avoid: twisting the torso open; shrugging; rounding the back; jerking the weight.

**64 · `strength/banded-row.mp4` — Banded row**
- Camera: side-on. Kit: resistance band looped around the rack upright at chest height.
- Show: Standing facing the anchor, feet hip-width, knees soft, hips sitting back slightly, a band handle in each hand with the arms straight. Pull the handles to the ribs, elbows close to the body and shoulders down, then return slowly.
- App cue: "Anchor the band, sit back slightly, and pull the handles to the ribs while keeping the shoulders down."
- Avoid: shrugging; leaning back to pull; letting the band snap back.

**65 · `strength/face-pull.mp4` — Face pull**
- Camera: side-on. Kit: resistance band looped around the rack at head height.
- Show: Standing tall facing the anchor, arms straight forward holding the band. Pull the band toward the face with the elbows high and wide, hands finishing beside the ears, squeezing the shoulder blades together, then return slowly.
- App cue: "Pull the band toward your face, elbows high, squeezing the shoulder blades — the posture running slowly erodes."
- Avoid: leaning back; the elbows dropping; shrugging.

**66 · `strength/inverted-row.mp4` — Inverted row**
- Camera: side-on. Kit: barbell set across the rack at about hip height.
- Show: Lying underneath the bar, gripping it with straight arms a little wider than the shoulders, heels on the floor, body straight from head to heels. Pull the chest up to the bar, squeezing the shoulder blades, then lower under control.
- App cue: "Body straight underneath a bar or table edge, pull the chest to it. Walk the feet in to make it easier."
- Avoid: the hips sagging; the chin poking toward the bar; jerking.

**67 · `strength/pull-up.mp4` — Pull-up**
- Camera: side-on. Kit: the pull-up bar on the rack.
- Show: Hanging from the bar with an overhand grip a little wider than the shoulders, arms straight, legs still. Pull until the chin clears the bar, then lower all the way to straight arms under control. Two reps.
- App cue: "Pull until the chin clears the bar, then lower fully under control — the lowering counts as much as the pull."
- Avoid: swinging or kicking; half reps; craning the neck over the bar.

#### Carry

**68 · `strength/farmers-carry.mp4` — Farmer's carry**
- Camera: side-on, tracking. Kit: pair of dumbbells.
- Show: Standing tall with a dumbbell in each hand at the sides, shoulders back and down. Walk with purpose in a straight line, left to right, with steady, normal steps.
- App cue: "Stand tall and walk with purpose. If your shoulders round forward, the weight is too heavy or the distance too far."
- Avoid: the shoulders rounding forward; leaning; shuffling.

**69 · `strength/suitcase-carry.mp4` — Suitcase carry**
- Camera: front-on, tracking backward — the performer walks toward the camera as it moves back at the same speed. Kit: one dumbbell.
- Show: A dumbbell in the right hand only, the other arm relaxed. Walk tall and steady, shoulders level and the torso upright — not leaning away from the weight. This one can't loop perfectly; keep the camera's distance from the performer steady and start and end at the same point in the stride.
- App cue: "One weight, carried on one side. Resist leaning away from it — the core works to keep you upright, not the arm."
- Avoid: leaning to either side; hitching one shoulder up; the weight swinging.

**70 · `strength/overhead-carry.mp4` — Overhead carry**
- Camera: side-on, tracking. Kit: one kettlebell.
- Show: The right arm locked straight overhead holding the kettlebell — bell resting on the back of the forearm, upper arm beside the ear, ribs down. Walk slowly and steadily, left to right.
- App cue: "Arm locked straight overhead, walk slowly and under control. Stop the set the moment the arm starts to waver."
- Avoid: the elbow bending; the arm drifting forward; leaning back.

#### Balance

**71 · `strength/single-leg-balance.mp4` — Single-leg balance**
- Camera: front-on. Kit: none — no wall, box, step, chair or any support in shot.
- Show: Standing tall on the right leg, the left knee lifted to about hip height with the shin hanging down, arms relaxed at the sides or slightly out. Hold steady, with only the small, natural corrections at the ankle that balancing involves.
- App cue: "Stand tall on one leg and stay steady. Progress by closing your eyes or standing on something soft."
- Avoid: leaning; one hip dropping; holding on to anything.

**72 · `strength/single-leg-box-touch.mp4` — Single-leg box touch**
- Camera: three-quarter. Kit: the three small blocks on the floor — one in front of the standing foot, one to its left, one behind — each about 30–40 cm from it.
- Show: Standing on the right leg, knee soft, hands on the hips; the standing knee and hip bend a little as the foot reaches. Reach the left foot to lightly tap the block in front and return to balance, then tap the block to the side and return, then the block behind and return. Slow and controlled; the left foot never rests.
- App cue: "Standing on one leg, reach the other foot to lightly tap a low box in front, to the side, then behind, returning to balance each time."
- Avoid: putting weight on the tapping foot; the standing knee falling inward; the hips dropping.

#### Plyometric

**73 · `strength/pogo-hops.mp4` — Pogo hops**
- Camera: side-on. Kit: none.
- Show: Small, springy hops in place on the balls of both feet — stiff ankles, knees almost straight, arms relaxed, the shortest possible time on the ground. Continuous, quick and light, at two to three hops a second for the whole clip.
- App cue: "Small, springy hops off the balls of your feet — stiff ankles, minimal time on the ground."
- Avoid: landing on the heels; bending the knees a lot; jumping high.

**74 · `strength/box-jump.mp4` — Box / hurdle jump**
- Camera: side-on. Kit: box.
- Show: Standing a short step in front of the box, swing the arms back and jump up onto it, landing softly and quietly with bent knees and both whole feet on the box; stand tall; step down one foot at a time, never jumping down; return to the start position.
- App cue: "Explode up, land soft and quiet with bent knees. Full recovery between jumps — quality over fatigue."
- Avoid: a stiff, loud landing; the knees falling inward; landing on the edge of the box; jumping back down.

**75 · `strength/hurdle-hop.mp4` — Hurdle hop**
- Camera: side-on, fixed, with all three hurdles in frame. Kit: the three mini hurdles in a row, about 70 cm apart.
- Show: Two-footed hops forward over each low hurdle in turn — quick, light contacts on the balls of the feet, arms helping the rhythm, only just high enough to clear — then walk back to the start, so the clip loops.
- App cue: "Small forward hops over a low obstacle — quick, light contacts, not maximal height."
- Avoid: big, high jumps; pausing on the ground between hops; heavy landings.

**76 · `strength/lateral-bound.mp4` — Lateral bound**
- Camera: front-on. Kit: none.
- Show: Standing on the right leg, push off sideways to land softly on the left leg, sinking into the hip with the knee over the foot, and hold the landing for a moment; then bound back to land on the right leg and hold. Two bounds each way.
- App cue: "Push off one leg sideways, land softly on the other and hold it — control on landing matters more than distance."
- Avoid: the landing knee falling inward; a stiff landing; wobbling out of the landing; bounding too far.

**77 · `strength/depth-jump.mp4` — Depth jump**
- Camera: side-on. Kit: box.
- Show: Standing on the box, step (don't jump) off, land on both feet and immediately rebound straight up as high as possible with the shortest possible time on the ground; land softly; walk back and step up onto the box, finishing where it started.
- App cue: "Step off the box, land, and rebound up immediately — minimal ground time. The most demanding entry here; earn it with the others first."
- Avoid: jumping off the box; sinking deep on landing before the rebound; a stiff, loud final landing.

✂ ---- PROMPT END ----

---

## Appendix A — which clip is which, by the app's own ids

For the session that wires the clips into the app. Strength clips map to `EXERCISES` ids
(`src/strength/library.ts`); stretches to `STRETCHES` ids (`src/science/stretches.ts`); warm-up drills to
`WARMUP_MOVEMENTS` keys (`src/science/warmup.ts`), plus `potentiate` for the strides phase. "Today" says
what the app shows in that place now: a looping WebP (`exercise.anim`, `assets/exercise-animations/`), the
four-frame anatomical artwork (`STRETCH_MOTION_IDS` in `web/app.ts`), the schematic two-pose figure, or
nothing. File names follow the app's names, so they do not always match the old WebP slugs — map by id.

| # | File | App id | Name in the app | Today |
|---|---|---|---|---|
| 1 | `strength/goblet-squat.mp4` | `squat` | Goblet / bodyweight squat | WebP `goblet-squat` |
| 2 | `warm-up/ankle-rocks.mp4` | `ankle_rocks` | Ankle rocks, 8–12 each side | no demo |
| 3 | `warm-up/leg-swings-front-to-back.mp4` | `leg_swings_fb` | Leg swings front-to-back, 8–12 each side | no demo |
| 4 | `warm-up/leg-swings-side-to-side.mp4` | `leg_swings_lat` | Leg swings side-to-side, 8–12 each side | no demo |
| 5 | `warm-up/walking-lunge-with-a-reach.mp4` | `walking_lunge` | Walking lunge with a reach, 5–8 each side | no demo |
| 6 | `warm-up/a-march.mp4` | `a_march` | Marching on the spot or A-march, 2 × 15–20 m | no demo |
| 7 | `warm-up/a-skip.mp4` | `a_skip` | A-skip, 2 × 15–20 m | no demo |
| 8 | `warm-up/strides.mp4` | `potentiate` | Strides (the warm-up's stride phase) | no demo |
| 9 | `warm-up/high-knees.mp4` | `high_knees` | High knees, 2 × 10–20 m | never shown to a runner — see B |
| 10 | `warm-up/heel-recovery-ankling.mp4` | `ankling` | Heel recovery / ankling, 2 × 15–20 m | never shown to a runner — see B |
| 11 | `stretches/standing-quad-stretch.mp4` | `standing-quad` | Standing quad stretch | artwork `standing-quad` |
| 12 | `stretches/standing-hamstring-stretch.mp4` | `standing-hamstring` | Standing hamstring stretch | artwork `standing-hamstring` |
| 13 | `stretches/calf-stretch-against-a-wall.mp4` | `calf-wall` | Calf stretch against a wall | artwork `wall-calf` |
| 14 | `stretches/kneeling-hip-flexor-stretch.mp4` | `hip-flexor` | Kneeling hip flexor stretch | artwork `kneeling-hip-flexor` |
| 15 | `stretches/figure-four-glute-stretch.mp4` | `figure-four` | Figure-four glute stretch | artwork `figure-four-glute` |
| 16 | `stretches/childs-pose.mp4` | `childs-pose` | Child's pose | artwork `childs-pose` |
| 17 | `strength/step-up.mp4` | `stepUp` | Step-up | WebP `step-up` |
| 18 | `strength/box-squat.mp4` | `boxSquat` | Box squat | schematic |
| 19 | `strength/front-rack-squat.mp4` | `frontRackSquat` | Front-rack squat | schematic |
| 20 | `strength/step-down.mp4` | `boxStepDown` | Step-down | schematic |
| 21 | `strength/pistol-squat.mp4` | `pistolSquat` | Pistol squat | schematic |
| 22 | `strength/romanian-deadlift.mp4` | `rdl` | Romanian deadlift | WebP `romanian-deadlift-dumbbell` |
| 23 | `strength/single-leg-rdl.mp4` | `singleLegRdl` | Single-leg RDL | schematic |
| 24 | `strength/kettlebell-deadlift.mp4` | `kettlebellDeadlift` | Kettlebell deadlift | schematic |
| 25 | `strength/barbell-deadlift.mp4` | `barbellDeadlift` | Barbell deadlift | schematic |
| 26 | `strength/good-morning.mp4` | `goodMorning` | Good morning | schematic |
| 27 | `strength/kettlebell-swing.mp4` | `kettlebellSwing` | Kettlebell swing | schematic |
| 28 | `strength/hip-thrust.mp4` | `barbellHipThrust` | Hip thrust | schematic |
| 29 | `strength/split-squat.mp4` | `splitSquat` | Split squat | WebP `split-squat-dumbbell` |
| 30 | `strength/reverse-lunge.mp4` | `lunge` | Reverse lunge | WebP `reverse-lunge` |
| 31 | `strength/walking-lunge.mp4` | `walkingLunge` | Walking lunge | schematic |
| 32 | `strength/lateral-lunge.mp4` | `lateralLunge` | Lateral lunge | schematic |
| 33 | `strength/deficit-reverse-lunge.mp4` | `deficitLunge` | Deficit reverse lunge | schematic |
| 34 | `strength/clamshell.mp4` | `clamshell` | Clamshell | WebP `clamshell` |
| 35 | `strength/glute-bridge.mp4` | `gluteBridge` | Glute bridge | WebP `glute-bridge` |
| 36 | `strength/single-leg-glute-bridge.mp4` | `singleLegGluteBridge` | Single-leg glute bridge | schematic |
| 37 | `strength/fire-hydrant.mp4` | `fireHydrant` | Fire hydrant | schematic |
| 38 | `strength/calf-raise.mp4` | `calf` | Calf raise | WebP `standing-calf-raise` |
| 39 | `strength/bent-knee-calf-raise.mp4` | `soleus` | Bent-knee calf raise | WebP `single-leg-standing-calf-raise` |
| 40 | `strength/seated-calf-raise.mp4` | `seatedCalfRaise` | Seated calf raise | schematic |
| 41 | `strength/single-leg-calf-raise.mp4` | `singleLegCalfRaise` | Single-leg calf raise | schematic |
| 42 | `strength/loaded-calf-raise.mp4` | `loadedCalfRaise` | Loaded calf raise | schematic |
| 43 | `strength/plank.mp4` | `plank` | Plank | WebP `plank` |
| 44 | `strength/side-plank.mp4` | `sidePlank` | Side plank | WebP `side-plank` |
| 45 | `strength/side-plank-leg-raise.mp4` | `sidePlankLegRaise` | Side plank with leg raise | schematic |
| 46 | `strength/swiss-ball-plank.mp4` | `swissBallPlank` | Swiss ball plank | schematic |
| 47 | `strength/dead-bug.mp4` | `deadbug` | Dead bug | WebP `dead-bug` |
| 48 | `strength/bird-dog.mp4` | `birddog` | Bird-dog | WebP `bird-dog` |
| 49 | `strength/plank-shoulder-tap.mp4` | `plankShoulderTap` | Plank shoulder tap | schematic |
| 50 | `strength/mountain-climber.mp4` | `mountainClimber` | Mountain climber | schematic |
| 51 | `strength/hollow-hold.mp4` | `hollowHold` | Hollow hold | schematic |
| 52 | `strength/swiss-ball-stir-the-pot.mp4` | `swissBallStirThePot` | Swiss ball stir the pot | schematic |
| 53 | `strength/russian-twist.mp4` | `russianTwist` | Russian twist | schematic |
| 54 | `strength/woodchop.mp4` | `woodchop` | Woodchop | schematic |
| 55 | `strength/palof-press.mp4` | `palofPress` | Palof press | schematic |
| 56 | `strength/push-up.mp4` | `pushup` | Push-up (incline if needed) | WebP `push-up` |
| 57 | `strength/incline-push-up.mp4` | `inclinePushUp` | Incline push-up | WebP `incline-push-up` |
| 58 | `strength/dumbbell-shoulder-press.mp4` | `shoulderPressDumbbell` | Dumbbell shoulder press | schematic |
| 59 | `strength/kettlebell-shoulder-press.mp4` | `shoulderPressKettlebell` | Kettlebell shoulder press | schematic |
| 60 | `strength/bench-press.mp4` | `benchPress` | Bench press | schematic |
| 61 | `strength/overhead-press.mp4` | `overheadPressBarbell` | Overhead press | schematic |
| 62 | `strength/bent-over-row.mp4` | `bentOverRow` | Bent-over row | schematic |
| 63 | `strength/single-arm-row.mp4` | `singleArmRow` | Single-arm row | schematic |
| 64 | `strength/banded-row.mp4` | `bandedRow` | Banded row | schematic |
| 65 | `strength/face-pull.mp4` | `bandedFacePull` | Face pull | schematic |
| 66 | `strength/inverted-row.mp4` | `invertedRow` | Inverted row | schematic |
| 67 | `strength/pull-up.mp4` | `pullUp` | Pull-up | schematic |
| 68 | `strength/farmers-carry.mp4` | `farmersCarry` | Farmer's carry | schematic |
| 69 | `strength/suitcase-carry.mp4` | `suitcaseCarry` | Suitcase carry | schematic |
| 70 | `strength/overhead-carry.mp4` | `overheadCarry` | Overhead carry | schematic |
| 71 | `strength/single-leg-balance.mp4` | `balance` | Single-leg balance | schematic (its WebP was never made) |
| 72 | `strength/single-leg-box-touch.mp4` | `singleLegBoxTouch` | Single-leg box touch | schematic |
| 73 | `strength/pogo-hops.mp4` | `pogo` | Pogo hops | WebP `pogo-hops` |
| 74 | `strength/box-jump.mp4` | `boxjump` | Box / hurdle jump | WebP `box-jump` |
| 75 | `strength/hurdle-hop.mp4` | `hurdleHop` | Hurdle hop | schematic |
| 76 | `strength/lateral-bound.mp4` | `lateralBound` | Lateral bound | schematic |
| 77 | `strength/depth-jump.mp4` | `depthJump` | Depth jump | schematic |

## Appendix B — how the clips get into the app (built 2026-11-30)

The full record is `notes/demo-videos.md`. In short:

- **Where they go.** `docs/videos/<warm-up|stretches|strength>/<name>.mp4`, with a `<name>.jpg` still
  beside each — files served beside the page like the coach audio, not inlined (the page is already
  about 14 MB). `tools/prepare-clips.ts <folder>` puts them there: it matches each download by its number
  or name, and `tools/clip-convert.swift` (Apple's AVFoundation, nothing to install) crops to the centre
  square, scales to 720 × 720, strips the sound, makes it quick to start and takes the still.
- **How they show.** The build lists the clips on disk (`CLIPS` in the page); each shows where its
  movement is shown — the exercise thumbnails and full-size player, the stretch player, and the warm-up
  card's drills — and nothing changes until its file exists. A clip that will not load puts the old
  picture back (the phone can run a newer page than the videos it was built with). Reduce Motion shows
  the still and never autoplays.
- **Mirroring.** Clips show the right side; the stretch player mirrors a clip for the left side. The
  shirt is plain (no logo), so a mirrored clip shows nothing backwards.
- **The iPhone app** takes new clips with its next Xcode build; the over-the-air update carries the page
  alone.
- **Two warm-up drills never reach a runner.** `pickMovements()` adds `ankling` for hard and maximal
  sessions and then cuts the list to five, which drops it every time; `high_knees` is never picked at
  all. A sweep of 184 real sessions × 4 abilities × 7 conditions gave both 0. Clips 9 and 10 are briefed
  anyway (marked optional on the page) so either can be switched on later; whether to change the engine
  is the owner's call.
- **The owner checks every clip's technique before it ships.** A wrong demonstration can injure a runner.
- `test/videos-brief.test.ts` holds this file to the code: an exercise, stretch or warm-up drill with no
  clip here fails it, and so does a cue quoted here that no longer matches the app's words.
  `test/demo-clips.test.ts` holds the page, the clip list and the app's handling of clips.
