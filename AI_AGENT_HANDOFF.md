# Baby Steps AI Agent Handoff

This document is the onboarding + execution runbook for a new AI coding agent taking over this repo.

## 1) Product Intent (North Star)

Baby Steps is a **music theory learning lab** for adults, not just a virtual instrument.  
Users experiment with harmony/scales/cadences, hear immediate audio feedback, and transfer concepts to real piano.

Core UX principles:
- Instant audio + visual mapping between concept and keyboard.
- Minimal clicks to run musical examples.
- Structured progression from beginner to advanced theory fluency.
- AI coach should produce playable concept artifacts and route users into guided lessons.

## 2) Current Build Status

Branch at handoff: `codex/baby-steps-hallmark-journey`
Latest verified base commit: `ef902c1`

### Completed milestones
- Milestone 1: Threaded AI coach + structured artifact response.
- Milestone 2: Artifact card playback policies + cadence quiz + mastery tracking.
- Milestone 3: Lesson Stack + continue flow + completion events wired into progress.

Reference checklist:
- `/Users/macstudiodaddy/projects/Baby Steps/IMPLEMENTATION_TODO.md`

## 3) Runtime/Stack Overview

### Frontend
- Plain HTML/CSS/JS app (no SPA framework).
- Main files:
  - `/Users/macstudiodaddy/projects/Baby Steps/index.html`
  - `/Users/macstudiodaddy/projects/Baby Steps/styles.css`
  - `/Users/macstudiodaddy/projects/Baby Steps/app.js`
  - `/Users/macstudiodaddy/projects/Baby Steps/theory.js`

### Backend
- Single Node server:
  - `/Users/macstudiodaddy/projects/Baby Steps/server.js`
- AI endpoints:
  - `POST /api/coach`
  - `POST /api/coach/stream` (NDJSON stream)
  - `GET /api/coach/status`
- Repertoire MIDI proxy:
  - `GET /api/repertoire/midi?url=...`

### Audio engine
- Canonical doc:
  - `/Users/macstudiodaddy/projects/Baby Steps/MUSIC_ENGINE.md`
- Current baseline:
  - Tone.js sampler primary
  - audio-clock scheduling for musical events
  - no chained timeout scheduling for audio

## 4) Key Data + Persistence

### Browser storage
- Progress key: `baby-steps-progress-v1`
- Coach threads key: `baby-steps-coach-threads-v1`
- Coach lesson stack key: `baby-steps-coach-lesson-stack-v1`

### Progress fields currently in use
- `theoryCompletedLessons`
- `theoryLessonRuns`
- `theoryCustomLessons`
- `conceptMastery`
- `artifactAttempts`

### Repertoire data
- `/Users/macstudiodaddy/projects/Baby Steps/data/repertoire.json`
- `/Users/macstudiodaddy/projects/Baby Steps/data/repertoire_styles.json`
- `/Users/macstudiodaddy/projects/Baby Steps/data/repertoire.seed.js`

## 5) Features Currently Live (User-facing)

- Piano keyboard with highlight window (8 white-key span).
- Palette tabs:
  - Chords, Scales, Arpeggios, Modes, Pentatonic, Color, Secondary, Borrowed, Substitution, Cadences.
- Explore Harmony toggle in Chords tab.
- Right-side drawer:
  - Session controls (BPM/subdivision/mode)
  - Concept Lab + Glossary
  - Repertoire & Studies
  - Guided Exercises
- AI Coach panel:
  - threaded conversation
  - artifact cards (`Play`, `Try`, `Save to Stack`, `Open Full Lesson`)
  - cadence quiz grading + mastery counters
  - Lesson Stack with `Continue Lesson`, `Play`, `Remove`
- Theory mode:
  - guided lessons with objective/steps/pass criteria
  - lesson completion tracking
  - custom generated lessons from coach artifacts

## 6) Locked Behavior Rules (Do Not Break)

- Circular resolve + green/confetti is only for chord-palette-style row sweeps.
- Cadence demos/artifacts are fixed-sequence (no circular wrapping).
- Audio events must remain audio-clock scheduled.
- AI coach remains threaded (not single-turn stateless output).

## 7) Immediate Next Work (Milestones 4–7)

## Milestone 4: Auth + Profile + Badges (Supabase + Google)

Goal:
- User account system with Google login and cloud persistence for progress, concept mastery, artifact attempts, coach threads, lesson stack, profile, and badges.
- Product inspiration may come from real piano lessons, personal piano exploration, ADHD-friendly learning needs, and app-design iteration, but do not treat any outside lesson date as the app's use case or deadline unless the user explicitly says so.

Current code already present in this branch:
- `supabase.js` with Supabase client bootstrap, Google OAuth, profile creation, progress load/save, local-to-cloud migration, and badge helpers.
- `/api/config` in `server.js` exposing public Supabase URL and anon key from environment variables.
- `supabase/migrations/001_user_profiles.sql` for `profiles`, `user_progress`, `badges`, and RLS policies.
- Header sign-in/user pill markup and drawer profile/badge markup in `index.html`.
- Profile/badge/auth integration helpers in `app.js`.

Tasks:
1. Confirm Supabase project setup:
   - `SUPABASE_URL`
   - `SUPABASE_ANON_KEY`
   - Google provider enabled
   - local and hosted redirect URLs configured
   - migration SQL applied
2. Confirm Google sign-in/out works from the existing header controls.
3. Harden migration and merge behavior:
   - first sign-in uploads local data only when the cloud profile is empty
   - existing cloud data wins unless an explicit merge strategy is added
   - never break signed-out localStorage use
4. Persist/load the full lesson-ready profile payload:
   - `progress`
   - `progress.conceptMastery`
   - `progress.artifactAttempts`
   - coach threads
   - lesson stack
   - earned badges
5. After cloud load or migration, re-render:
   - lesson stack
   - profile panel
   - mastery stats
   - badges
   - theory progress
   - coach surfaces
6. Verify the existing lesson stack and profile surfaces still work signed out, signed in, after refresh, and on a second device/browser.

Acceptance:
- Signed-in user sees persistent progress, lesson stack, concept mastery, artifact attempts, and earned badges across sessions/devices.
- User can start on one device, sign in on another, and see the same Baby Steps learning state.
- Signed-out local practice remains functional.

## Milestone 5: Chords Dropdown Mode Redesign

Goal:
- Replace fixed “Chords tab label” concept with mode dropdown:
  - `Chord Palette`
  - `Circle of Fifths`
  - `Cadences`

Tasks:
1. Build dropdown in chord section header.
2. Add interactive circle of fifths mode.
3. Expand cadence catalog UI to support more cadence families.
4. Preserve current chord-palette behavior exactly (especially row/column sweep logic).

Acceptance:
- Mode switching stable and each mode plays correct musical behavior.

## Milestone 6: Score Import

Phase A:
- Import/play ABC, MIDI, MusicXML.
- Convert imported material to lesson artifact cards.

Phase B:
- PDF sheet pipeline (OMR + correction UI + confidence score).

Acceptance:
- User imports score and can play + save it as lesson artifact.

## Milestone 7: Google Drive Integration

Goal:
- Drive picker + import to internal library.

Tasks:
1. Add OAuth scopes for Drive read access.
2. Add picker flow.
3. Ingest selected score files through Milestone 6 pipeline.
4. Store imported items as playable artifacts/cards.

Acceptance:
- User can select files from Drive and run them inside Baby Steps.

## 8) Suggested Branching + PR Strategy

- Keep one branch per milestone:
  - `codex/lesson-artifacts-m4-auth-profile-badges`
  - `codex/lesson-artifacts-m5-chord-dropdown-modes`
  - `codex/lesson-artifacts-m6-score-import`
  - `codex/lesson-artifacts-m7-drive-integration`
- Keep PRs milestone-scoped (no mixed milestone changes).
- Run checks before each push:
  - `npm run check`

## 9) Quick Start for New Agent

1. Install deps:
```bash
npm install
```
2. Start app:
```bash
npm start
```
3. Open:
- `http://localhost:3000` (or configured `PORT`)
4. Validate baseline quickly:
- open Coach mode
- generate artifact
- save to stack
- continue lesson in Theory mode

## 10) Known Risks / Cautions

- Avoid introducing new timing systems; reuse existing scheduler path.
- Keep chord simultaneity tight (no audible spread).
- Do not ship copyrighted songs/audio files without proper rights.
- Preserve existing storage keys unless explicit migration code is added.

## 12) Theory Cards product

Theory Cards is a mode inside the lab, plus a public page at `landing.html` (`/welcome` serves the same file).

Pitch: "Learn music theory in 5 minutes a day, with cards you can hear and play."

Home is today's theory set. Song examples live on a secondary tab, Theory in real music.

### Files
- `theory-cards.js` — mode UI, onboarding, topic mastery, optional real-music tab, upgrade
- `theory-cards-model.js` — deck audio expansion, SM-2, topic curriculum, starter queue, MIDI fit, `keyboardDiagram`
- `theory-cards-product.js` — free/Pro rules, offline chord charts, email check, Stripe test-key check
- `data/theory-cards.json` — 350-card deck. Two grammar fixes only ("an octave", "an augmented triad"). Do not regenerate it.
- `manifest.webmanifest` — Add to Home Screen. Opens `index.html?mode=cards`.
- `data/song-decodes.json` — starter songs (chord patterns and one public-domain hymn, no lyrics)
- `landing.html`, `landing.css`
- `LAUNCH_CHECKLIST.md` — what Rey decides before live charges

### Storage (do not fold these into `baby-steps-progress-v1`)
- `baby-steps-theory-cards-v1` — reviews, streak, daily queue
- `baby-steps-theory-cards-product-v1` — level, goal, plan, usage
- `baby-steps-theory-cards-waitlist` — last email typed in this browser
- `data/waitlist.json` — server copy, gitignored

### Plan
- Free: one 8-card set a day (the day is claimed on the first grade), 3 song decodes a month. Reopening a song does not cost another decode.
- The first screen after onboarding is today's 8 theory cards, not a song. The first set comes from the level and topic (`starterQueue`): intervals, triads, scales, key signatures, or chord functions. Triads begin with a major chord, then a minor chord. Reading still starts on middle-C notes. Returning and intermediate skip the absolute basics. Extreme-range keyboard cards (below C3 or above C6) rank last. A new user is not queued at A0.
- Topics are levels with a mastery count (`topicMastery`): a card is known after a Good or Easy (`repetitions >= 1`). Some cards add one line, "Heard in: …", with Play. The In music tab can paste a chord chart or open a built-in pattern. It is not the home screen.
- The Pro wall appears when the free daily set is finished. Copy stays soft. Pro is unlimited daily sets. $4.99/month, $39/year, or $59 once (Founding lifetime, first 200, capped in Stripe). No trial.
- Checkout runs only with `sk_test_` plus price ids. Month and year are Checkout `subscription`. Lifetime is Checkout `payment` and needs `STRIPE_PRICE_LIFETIME`. A live secret is refused. Missing keys show the waitlist.
- Local testing: `?devPro=1` on localhost, or `THEORY_CARDS_DEV_PRO=1` to show "Unlock Pro on this device". Pro on a browser is not an account.
- Static hosting with no `/api` still plays cards, shows the on-card keyboard, and decodes pasted chords in the browser. Waitlist and checkout say checkout is opening soon.
- `?mode=cards` hides the lab header, the lab keyboard, and the controls drawer. Back in the card header returns to Explore. The same page is what Safari adds to the iPad home screen.

The study screen is one physical card in a short stack. While a card is showing, the only chrome is Back and the count. Today, In music, Pro, and the topic menu stay off the card (they return after the set, or on those views). Tap the card to flip it. The back shows that card's keyboard, Play, a short extract of the answer, the same topic name as the front, and Again / Good / Easy. The question and the answer are large enough to read on a phone, and a line breaks only at a colon, a comma, or a phrase. The real Baby Steps lockup, roundel and arched wordmark, sits in the top-left corner of the card. The card-type label sits in the top-right, clear of the logo. A single chord may add one "Heard in" line; the extra keyboards stay closed until that line is tapped. A progression does not add a Heard-in row.

### On-card keyboard
Every playable card draws its own keyboard on the back (`keyboardDiagram` in the model, DOM in `theory-cards.js`). No `/api`. Blue is the root, orange the 3rd, green the 5th, and any other tone is labeled (6, 7, 9, and scale degrees). A colored white key is that solid color for its whole length, including the part between the black keys. The legend lists only the roles on that diagram, and the ring line only if a note is actually shared with the previous chord. A progression draws every chord at rest, each on its own small keyboard. The voicings stay around middle C: a common tone holds, and the other notes move to the nearest chord tone. A ring marks a note shared with the previous chord. The Roman numeral is larger and blue, and the chord name is smaller on the next line. A single chord, interval, or scale is one octave from C to C. A "find this key" card keeps the real MIDI note. Playback still uses `scheduleMidiChordAt`. In cards mode the diagram is what lights, not the lab keyboard.

### Audio
Song cards use the same audio spec as the deck and `scheduleMidiChordAt` on the audio clock. Do not schedule song audio with chained `setTimeout`. Chord, progression, welcome, and pasted playback are shifted into MIDI 48–84. “Find this key” cards stay at the written pitch and are delayed until later sessions.

### Paste chords
`parseChordChart` accepts a chord chart (`C G Am F`, `Dm7 G7 Cmaj7`, optional `Key of G:`) and builds decode cards in memory. A name with no chord symbols can match `data/song-decodes.json`. Lyrics and the raw paste are not stored.

### Endpoints
- `POST /api/song-decode` — optional OpenAI blurb; always falls back to the written summary. A pasted chart may send `pattern`, `key`, and `summary` (already parsed, not the raw text). No key required. A missing API keeps the local summary.
- `GET /api/billing/status`, `POST /api/billing/checkout`, `GET /api/billing/confirm`
- `POST /api/waitlist`

## 11) Recommended First Task for Incoming Agent

Start Milestone 4 in this order:
1. Run `npm run check` and a signed-out browser smoke test to establish the current branch baseline.
2. Verify Supabase environment and Google redirect setup without committing secrets.
3. Apply/confirm `supabase/migrations/001_user_profiles.sql` in the Supabase project.
4. Test first sign-in migration from localStorage to `user_progress`.
5. Fix any gaps in cloud load re-rendering for lesson stack, profile, mastery, badges, theory progress, and coach surfaces.
6. Run a second-browser/device sync smoke before calling Milestone 4 ready.
