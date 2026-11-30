# Progress Tracker

## Current Milestone
Milestone 4: Supabase Google sign-in, signed-in profile persistence, local-to-cloud migration, lesson stack sync, concept mastery sync, artifact attempt sync, and profile/badge verification for cross-device use.

## Status
In progress.

## Completed Milestones
- Initialized project-specific spec context for Baby Steps Piano Lab.

## Technical Decisions
- Keep Baby Steps as a vanilla HTML/CSS/JS app served by the existing Node server.
- Integrate the decoder as an in-app learning/theory artifact without changing the audio stack or coach architecture.
- Treat premium polish as a shared frontend layer, not a redesign: CSS tokens/classes plus small DOM helpers.
- Blend Apple-like tactile restraint with Duolingo-like encouragement for adults: cozy, forgiving, serious about music, never mascot-driven.
- Treat Milestone 4 auth as an optional sync layer: signed-out localStorage remains valid, Supabase credentials stay in environment variables, and the minimum cloud payload is progress, concept mastery, artifact attempts, coach threads, lesson stack, profiles, and badges.

## Verification Log

## Isolated Experiment - 2026-11-01

- Micro-task: TypeSafe Jev image document-type/readability comparison, authorized by the user; not application integration.
- Status: Offline preparation and harness validation completed. Live Jev evaluation blocked by missing `TYPESAFE_API_KEY`; zero API requests and zero private-image uploads. Milestone 4 remains in progress.
- Execution mode: Existing Git repository and validated six-file project context; no new repository, dependencies, or changes to application runtime files.
- Files touched: `experiments/jev-image/` (generator, evaluator, shared helpers, 13 tests, README, 50 original SVG/PNG fixtures, contact sheet, timestamped reports); `context/architecture.md`; `context/ai_workflow_rules.md`; `context/progress_tracker.md`.
- Verification: `node experiments/jev-image/generate-fixtures.mjs` passed using installed Chrome after the bundled Playwright browser was absent and sandbox launch required approval. Inspected the generated contact sheet. `node --test experiments/jev-image/test.mjs` passed 13/13. `npm run check` and `git diff --check` passed.
- Offline comparison: Fixed contrast/edge rules flagged all 5 deliberately unusable synthetic images and none of the other 45. Remaining images need manual format selection. These are correlated, author-labeled synthetic fixtures, not real-photo validation or a measured human baseline.
- Live command: `node experiments/jev-image/evaluate.mjs --live --limit 50` exited 2 with a blocked report before any uploads. Evidence: `experiments/jev-image/results/2026-11-01T07-26-38-511Z-live/REPORT.md`. Accuracy, latency, tokens, and dollar cost for Jev remain unmeasured.
- Technical decisions: Pin `jev-1.14.0`, freeze exploratory threshold at 0.85, hash prompts and fixtures, send image bytes without truth labels, cap requests at 50 per invocation, disable redirects/retries, stop on the first service/schema failure, and preserve uncertainty via manual review. Do not confuse TypeSafe Jev with the separate JevImage service.
- Next step: Make `TYPESAFE_API_KEY` available securely, then perform the bounded live comparison. No claim of benefit or rollout decision is supported yet; any real-phone-photo test or app integration needs separate authorization.

## Session Completion - 2026-07-21

- Milestone: Magnet Chord cache-bust refresh
- Status: Completed after the in-app browser appeared to show the stale lesson.
- Clean check: `npm run check`; `git diff --check -- index.html app.js styles.css theory.js context/progress_tracker.md`; `curl -s http://localhost:3000/` verified the served asset keys are now `styles.css?v=20260721magnetfix`, `theory.js?v=20260721magnetfix`, and `app.js?v=20260721magnetfix`; Playwright smoke at plain `http://localhost:3000/` verified those fresh asset URLs load, the Magnet Chord lesson hides the audio/start controls, renders 3 walkthrough cards and 5 listening examples, plays `C -> A7 -> Dm` at 72 BPM with a 2-count per chord, and reports no console errors.
- Files touched: index.html, context/progress_tracker.md
- Technical decisions:
  - Bumped local cache keys for the edited CSS, theory data, and app logic so the in-app browser stops serving the prior lesson implementation.

## Session Completion - 2026-07-21

- Milestone: Magnet Chord lesson correction pass
- Status: Completed for the current sensation-first secondary dominant lesson surface; Milestone 4 remains in progress.
- Clean check: `npm run check`; `git diff --check -- app.js styles.css theory.js context/progress_tracker.md`; Playwright desktop smoke at `http://localhost:3000/?v=magnet-lesson-fix-20260721a` verified the lesson title and thesis, 3 `What The Song Is Doing` walkthrough cards, 4 song-use reasons, 5 listening example buttons, hidden Lesson Audio/Stop Audio/Start Lesson/Play Example/Log My Attempt/Check Pass controls, slow `C -> A7 -> Dm` playback status at 72 BPM with a 2-count per chord, final prepared-move status, no console errors, and no horizontal overflow. Playwright mobile smoke at `http://localhost:3000/?v=magnet-lesson-fix-mobile-20260721a` verified the comparison and walkthrough grids stack to one column on 390px mobile, the audio/log controls stay hidden, no console errors occur, and there is no horizontal overflow.
- Files touched: app.js, styles.css, context/progress_tracker.md
- Technical decisions:
  - Removed the generic Theory Studio narration and pass/check controls from the felt-grammar lesson because they distracted from listening and duplicated the example-card flow.
  - Slowed felt-grammar playback to 72 BPM with a 2-count per chord so learners can feel setup and arrival instead of hearing a rapid chord list.
  - Expanded the lesson from a token-style card into a real explanatory map: plain arrival, prepared arrival, musical reason, when-to-use cases, and transfer across voicing/key.
  - Kept the correction inside existing frontend theory/audio helpers without changing persistence, backend APIs, or the shared audio architecture.

## Session Completion - 2026-07-21

- Milestone: Sensation-first secondary dominant lesson prototype
- Status: Completed as a polished Theory Studio lesson slice; Milestone 4 remains in progress.
- Clean check: `npm run check`; Playwright desktop smoke at `http://localhost:3000/?v=magnet-lesson-smoke-20260721b` verified the Progressions & Harmony lesson title `From List To Sentence: The Magnet Chord`, the thesis `Harmony is not chords in a row. Harmony is a sentence with direction.`, five felt-example buttons, the `G -> E7 -> Am` example playback status, no console errors, and no horizontal overflow; Playwright mobile smoke at `http://localhost:3000/?v=magnet-lesson-mobile-20260721a` verified the lesson renders on a 390px viewport, the comparison stack is one column, five example buttons remain available, no console errors occur, and there is no horizontal overflow.
- Files touched: theory.js, app.js, styles.css, context/progress_tracker.md
- Technical decisions:
  - Reframed the existing secondary-dominants curriculum slot as a Baby Steps felt-grammar lesson rather than adding a detached prototype.
  - Added a `felt_grammar` guided practice mode that reuses `buildChordMidi()` and `playMidiNotes()` instead of adding a new audio engine or scheduling model.
  - Kept the theory label last: the lesson teaches plain vs prepared chord movement, same-key voicing transfer, and new-key transfer before naming the setup as a secondary dominant.
  - Matched the existing Theory Studio progress mechanics instead of adding new persistence or pass-rule infrastructure.

## Session Completion - 2026-06-21

- Milestone: Chord dictionary press-and-hold key preview
- Status: Completed for Chord Reference dictionary rows.
- Clean check: `npm run check`; `git diff --check -- app.js styles.css index.html context/progress_tracker.md`; standalone Playwright smoke at `http://localhost:3001/?v=dictionary-hold-preview-20260621c` verified the dictionary header has 0 `[data-dictionary-action="play"]` buttons, pressing and holding the `Major` row applies `.dictionary-row.is-holding` and lights the top piano keys `C3`, `E3`, and `G3`, releasing clears the holding row and active piano keys, reports no console errors, and keeps the page without horizontal overflow. Row click audition remains covered by `http://localhost:3001/?v=dictionary-hold-preview-20260621b`, which verified the row selects/plays and still has 0 header Play buttons.
- Files touched: index.html, app.js, styles.css, context/progress_tracker.md
- Technical decisions:
  - Removed the redundant Chord Reference header Play button because dictionary rows now serve as the playback controls.
  - Added visual-only press-and-hold preview for dictionary rows using the existing `highlightKeyboardHold()` / `clearKeyboardHighlights()` keyboard path.
  - Supported pointer, mouse, touch, and keyboard hold events so the preview works across desktop, tablet, and accessibility input paths.
  - Bumped the local asset cache keys again so preview reloads pick up the hold behavior.

## Session Completion - 2026-06-21

- Milestone: Chord dictionary row audition and long-hover theory toast
- Status: Completed for the Chord Reference dictionary rows.
- Clean check: `npm run check`; `git diff --check -- app.js styles.css index.html context/progress_tracker.md`; in-app browser smoke at `http://localhost:3001/?v=dictionary-audition-toast-20260621c` verified 35 dictionary rows, fresh `app.js`/`styles.css` cache keys, clicking `Major` and `Diminished` rows selects the row, enters the row audition state, updates the chord output to the selected formula/notes/feel, updates the Play button to the selected chord, reports no console errors, and has no horizontal overflow. Standalone Playwright smoke at `http://localhost:3001/?v=dictionary-audition-toast-20260621d` verified the long-hover theory toast appears for `Diminished`, includes the formula, notes, feel, and musical-use explanation, links through `aria-describedby`, hides after mouse-out, reports no console errors, and has no horizontal overflow.
- Files touched: index.html, app.js, styles.css, context/progress_tracker.md
- Technical decisions:
  - Made dictionary row selection also audition the selected chord through the existing `playMidiNotes()` path, so the separate Play button is no longer required.
  - Added compact theory/use metadata for every dictionary quality and exposed it through both accessible row labels and a delayed hover/focus toast.
  - Listened for both pointer and mouse hover events so the toast works across browser event models.
  - Bumped the local `app.js` and `styles.css` cache keys because stale script/style URLs were making previews appear older than the working tree.

## Session Completion - 2026-06-21

- Milestone: Clickable coach starter questions
- Status: Completed for the empty coach thread state.
- Clean check: `npm run check`; `git diff --check`; in-app browser smoke at `http://localhost:3001/?v=coachstarter-20260621a` verified the old static placeholder question is gone, three `.coach-starter-question` buttons render after expanding the coach, clicking `What makes V want to resolve to I?` submits it as a real user message, clears the input, removes the starter buttons, completes the assistant response, reports no browser console errors, and has zero horizontal overflow.
- Files touched: app.js, styles.css, context/progress_tracker.md
- Technical decisions:
  - Replaced the inert empty-state assistant paragraph with real starter question buttons.
  - Routed starter button clicks through the existing coach input and `askCoach()` path so the interaction behaves like a normal submitted question.
  - Styled starter questions as compact coach chips to make the affordance visibly tappable.

## Session Completion - 2026-06-21

- Milestone: Coach-to-lesson return path
- Status: Completed for coach-origin lesson navigation.
- Clean check: `npm run check`; `git diff --check`; in-app browser smoke at `http://localhost:3001/?v=coachreturn-20260621a` opened a saved coach lesson through the Lesson Board `Open` action, verified Theory mode shows the minimized coach dock plus a visible `Back to Coach` action, confirmed the dock remains available with no horizontal overflow, clicked `Back to Coach`, and verified the app switches to Coach mode, expands the coach, focuses the coach input, hides the return action, hides the Theory panel, and reports no browser console errors.
- Files touched: index.html, app.js, styles.css, context/progress_tracker.md
- Technical decisions:
  - Added Theory mode to the coach dock visibility contract so the coach does not disappear after opening a lesson.
  - Added a compact `Back to Coach` affordance that appears only after coach-origin lesson navigation.
  - Fixed the deep-link lesson route to use the current `setMode("theory")` helper instead of the stale `switchMode` check.
  - Added Theory-mode bottom padding so the fixed/minimized coach dock does not cover lesson content.

## Session Completion - 2026-06-21

- Milestone: Coach slow-symbol intent cleanup
- Status: Completed for the current coach action router.
- Clean check: `npm run check`; `git diff --check`; in-app browser smoke at `http://localhost:3001/?v=coachsymbols-20260621a` submitted the exact phrase `show my symbols for slow play` and verified the response routes locally as `Music symbol`, includes `rit.`, `rall.`, `Adagio`, and `Lento`, creates one concept card, creates zero chord-sequence artifacts, does not show `Cloud fallback model`, contains no raw `**` markdown, markdown links, or horizontal-rule separators, reports no browser console errors, and has zero horizontal overflow.
- Files touched: app.js, server.js, context/progress_tracker.md
- Technical decisions:
  - Expanded the local slow-tempo symbol intent matcher to catch plural and alternate phrasing such as `symbols`, `markings`, `tempo markings`, and `slow play`.
  - Added a coach-message markdown cleanup fallback for markdown links, horizontal-rule separators, and leading list markers before display.
  - Tightened the coach system prompt so cloud-generated assistant text avoids markdown syntax when fallback is needed.

## Session Completion - 2026-06-21

- Milestone: Coach action answers and ephemeral chat
- Status: Completed for the current coach dock behavior.
- Clean check: `npm run check`; `git diff --check`; in-app browser smoke at `http://localhost:3001/?v=coachactions-20260621c` verified the coach no longer restores previous chat turns after reload, renders answers without raw `**` markdown asterisks, answers `show me the symbol for play slowly` with a `Music symbol` response and concept card, answers `show me the notation of the F# major chord` with an SVG notation card labeled `F# Major notation`, reports no browser console errors, and has zero horizontal overflow. Earlier smoke at `http://localhost:3001/?v=coachactions-20260621a` verified `play a blues scale` plays through the local scale/audio path and writes the C blues scale notes to the scale output.
- Files touched: app.js, server.js, context/progress_tracker.md
- Technical decisions:
  - Made coach conversations session-ephemeral by clearing the old coach-thread localStorage key and no longer saving chat threads locally or uploading them during progress sync.
  - Kept explicitly saved coach lesson-stack artifacts persistent because those are deliberate study objects rather than casual chat history.
  - Added a frontend local-action router for concrete music requests before the generative coach call: blues-scale playback, slow-tempo markings, and chord notation.
  - Sanitized coach message display/persistence so model markdown emphasis markers do not leak into the chat surface.

## Session Completion - 2026-06-21

- Milestone: Coach dock chevron controls
- Status: Completed for the compact coach dock affordance.
- Clean check: `npm run check`; `git diff --check`; in-app browser smoke at `http://localhost:3001/?v=coachchevrons-20260621a` verified the minimized coach uses a 30px icon-only chevron button with no visible `Open` text, `aria-label="Expand coach"`, `aria-expanded="false"`, and zero horizontal overflow. Clicking it expands the coach, rotates the icon downward, keeps the visible label empty, sets `aria-label="Minimize coach"`, and updates `aria-expanded="true"`.
- Files touched: index.html, app.js, styles.css, context/progress_tracker.md
- Technical decisions:
  - Replaced the visible `Open` / `Minimize` text pill with an icon-only chevron button that matches a bottom dock: up to expand, down to collapse.
  - Kept accessible `aria-label`, `aria-expanded`, and tooltip text so the visual surface stays compact without hiding meaning from assistive tech.

## Session Completion - 2026-06-21

- Milestone: Compact AI coach dock
- Status: Completed for the current fixed coach surface.
- Clean check: `npm run check`; `git diff --check`; in-app browser smoke at `http://localhost:3001/?v=coachcompact-20260621b` verified the coach starts minimized as a 49px banner, shows `AI Piano Coach` with three quick prompt chips, hides messages/input/thread row/new-thread/lesson-board controls while minimized, has zero horizontal overflow, expands via `Open`, keeps the Lesson Board hidden by default, opens the board only through the `Board` toggle, closes the board again when minimized, and expands/focuses the input when a quick prompt is selected.
- Files touched: index.html, app.js, styles.css, context/progress_tracker.md
- Technical decisions:
  - Made the fixed coach minimized by default to reclaim practice space.
  - Kept quick suggested questions in the banner and made them fill/focus the input instead of auto-sending.
  - Kept the Lesson Board implementation but moved it behind an explicit `Board` toggle so it does not dominate the coach.

## Session Completion - 2026-06-21

- Milestone: Coach continue flow and Circle decoder shortcut
- Status: Completed for the current coach lesson-board and Circle of Fifths surfaces.
- Clean check: `npm run check`; `git diff --check`; in-app browser smoke at `http://localhost:3001/?v=coachfocus-20260621b` verified clicking Lesson Board `Continue` keeps the app in `compose`, keeps the fixed coach visible, focuses the lesson card, appends an in-place `Continuing here` coach message with the artifact card, keeps the Theory surface hidden, and exposes a separate `Open` button for the full Theory lesson. The same smoke verified the Circle of Fifths `Decoder` shortcut is visible, opens Theory intentionally, scrolls the existing Chord Decoder wheel into the viewport, and applies the decoder focus pulse.
- Files touched: index.html, app.js, styles.css, context/progress_tracker.md
- Technical decisions:
  - Changed Lesson Board `Continue` from a forced Theory-mode navigation into an in-place coach focus action.
  - Added an explicit `Open` action for users who do want the full Theory Studio lesson.
  - Added a compact Circle of Fifths `Decoder` shortcut that opens and focuses the existing Chord Decoder wheel instead of duplicating the wheel inline.

## Session Completion - 2026-06-21

- Milestone: Fixed bottom AI coach dock
- Status: Completed for the current Chords/Cadences learning surface.
- Clean check: `npm run check`; in-app browser smoke at `http://localhost:3001/?v=coachdock-20260621a` verified the AI Piano Coach computes as `position: fixed`, remains visible at the top of the page and after scrolling, uses bottom viewport anchoring on desktop and 390px mobile, preserves app-shell bottom padding so lower content is not hidden behind the dock, and reports no horizontal overflow.
- Files touched: index.html, styles.css, context/progress_tracker.md
- Technical decisions:
  - Changed the coach from CSS sticky behavior to a fixed bottom dock because sticky only activates relative to the panel's scroll position and did not make the coach always available.
  - Added mode-scoped bottom padding to the app shell so the fixed coach can float over the viewport without covering the final interactive content.
  - Constrained the dock height on mobile while keeping the coach input and lesson-board affordance available.

## Session Completion - 2026-06-21

- Milestone: Flash-card, chord-reference, and coach availability cleanup
- Status: Completed for the current Chords/Cadences learning surface.
- Clean check: `npm run check`; in-app browser smoke at `http://localhost:3001/?v=coachdictflash-20260621a` verified the flash-card prompt has 0 `.flash-prompt-step` panels and 0 `.flash-card-sequence` containers, VexFlow notation still renders, playback creates one active `.vexflow-step-glow` for chord 1 then chord 2, the dictionary renders 35 chord rows across 8 families, the selected-chord detail pane and dictionary notation pane are absent, the AI coach panel is bottom-sticky, and desktop/mobile checks had no horizontal overflow.
- Files touched: index.html, app.js, styles.css, context/progress_tracker.md
- Technical decisions:
  - Removed the remaining flash-card prompt panels because the card prompt, engraved staff, top keyboard, and playback now carry the task.
  - Added score-position glow during flash-card playback rather than introducing another keyboard or card visualization.
  - Changed Chord Reference into a full-width formula index and removed the selected-chord detail pane.
  - Expanded the chord dictionary from a starter set to triads, suspended/add tones, sixths, sevenths, altered sevenths, ninths, elevenths, and thirteenths.
  - Matched the piano dock pattern by making the AI Piano Coach bottom-sticky instead of fixed.

## Session Completion - 2026-06-21

- Milestone: Flash-card answer-side redundancy cleanup
- Status: Completed for the flipped plagal-cadence card.
- Clean check: `npm run check`; in-app browser smoke at `http://localhost:3001/?v=answer-lean-20260621a` verified the flipped flash card has 0 `.flash-answer-chord` panels, 0 `.flash-card-sequence` containers, renders a single full-width VexFlow notation panel labeled `IV/C` and `I`, reports no page errors, and has no horizontal overflow on desktop or 390px mobile.
- Files touched: index.html, app.js, styles.css, context/progress_tracker.md
- Technical decisions:
  - Removed the bulky answer-side chord panels because the answer title, engraved staff labels, playback, and top keyboard already communicate the two-chord resolution.
  - Kept the prompt-side two-step listening targets so the learner still has a clear front-of-card task.
  - Made the flipped answer layout a single-column notation surface instead of repeating note names in separate cards.

## Session Completion - 2026-06-21

- Milestone: VexFlow notation upgrade for flash cards and chord reference
- Status: Completed for the visible notation surfaces.
- Research: Compared VexFlow, OpenSheetMusicDisplay, and abcjs. Chose VexFlow because it is a browser-native JavaScript engraving library that outputs SVG/Canvas and can be loaded as a pinned script without changing the app framework.
- Clean check: `npm run check`; in-app browser smoke at `http://localhost:3001/?v=vexflow-notation-20260621a` verified the flash card and chord reference both render VexFlow SVG scores, the old hand-drawn `svg.flash-notation` and `svg.dictionary-notation` paths are absent, the answer side relabels the card score as `IV/C` and `I`, no fallback notation is shown, no page errors were reported, and desktop/mobile checks had no horizontal overflow.
- Files touched: index.html, app.js, styles.css, context/progress_tracker.md
- Technical decisions:
  - Loaded pinned VexFlow `5.0.0` from jsDelivr before `app.js`, matching the app's existing browser-script dependency pattern.
  - Replaced the hand-made staff SVGs with a shared VexFlow engraving helper and kept a compact fallback if the optional renderer is unavailable.
  - Kept the flash-card visual focused on the existing top keyboard plus engraved staff notation, without adding another piano keyboard surface.

## Session Completion - 2026-06-21

- Milestone: Cadence sequence play control
- Status: Completed for the Cadences view.
- Clean check: `npm run check`; Playwright smoke at `http://localhost:3001/?v=cadence-play-control-20260621a` verified 14 cadence sequences, 14 explicit full-cadence play buttons, the first `F-G-C` cadence enters `.playing` after pressing its play button, no horizontal overflow, and no page errors; screenshot `/tmp/baby-steps-cadence-play-control.png`.
- Files touched: app.js, styles.css, context/progress_tracker.md
- Technical decisions:
  - Added a compact play control to each cadence sequence so learners can hear the full ending without pressing every chord.
  - Preserved the existing single-chord tap behavior inside each cadence.
  - Kept playback on the existing `playMidiNotes()` path and reused the current cadence sequence highlighting.

## Session Completion - 2026-06-21

- Milestone: Pocket chord dictionary visual feature
- Status: Completed for an original, copyright-safe chord-reference panel inspired by Alfred's compact chord dictionary format.
- Research: Checked Alfred's official product page metadata for `Piano Chord Dictionary: Keyboard/Piano Book`, SKU `00-285`, canonical URL `https://www.alfred.com/products/piano-chord-dictionary-00-285`, current product barcode/ISBN `9780882841540`, price metadata `$6.99`, tags including `Morton Manus`, `Keyboard/Piano`, `Piano`, and `Book`; used the provided cover photo only to understand the reference-book layout and did not copy book artwork or page content.
- Clean check: `npm run check`; Playwright smoke at `http://localhost:3000/?v=chord-dictionary-desktop-20260621a` and `http://localhost:3000/?v=chord-dictionary-mobile-20260621a` verified `#chordDictionaryPanel` is visible, renders 10 chord-quality rows, switches from `C` to `C7`, changes note chips from 3 to 4 notes, renders keyboard and notation visuals, has no horizontal overflow on desktop or 390px mobile, and reports no page errors; follow-up smoke at `http://localhost:3000/?v=chord-dictionary-spelling-20260621a` verified C7 note spelling as `C E G Bb` in both chips and keyboard labels.
- Files touched: index.html, styles.css, app.js, context/progress_tracker.md
- Technical decisions:
  - Built an original Baby Steps `Pocket Chord Dictionary` book-spread panel rather than recreating Alfred's copyrighted cover or page designs.
  - Kept the feature inside the Chords palette and tied it to the existing selected root and chord quality.
  - Used existing chord/audio helpers and `playCurrentChord()` for playback.
  - Used formula-aware spelling so flat formulas such as dominant 7 show `Bb` instead of `A#` for C7.

## Session Completion - 2026-06-21

- Milestone: Anki-like chord flash card MVP
- Status: Completed for a first frontend-only plagal-cadence card.
- Clean check: `npm run check`; Playwright smoke at `http://localhost:3000/?v=flash-card-smoke-20260621b` verified `#flashCardPanel` is visible, renders one staff SVG, renders two mini keyboard chord maps with 6 highlighted notes total, switches the test focus from Ear to Shape, flips to the answer side, shows `F/C -> C`, and reports no page errors; Playwright layout smoke at `http://localhost:3000/?v=flash-card-layout-desktop-20260621a` and `http://localhost:3000/?v=flash-card-layout-mobile-20260621a` verified desktop and 390px mobile layouts have no horizontal overflow and captured `/tmp/baby-steps-flash-card-desktop.png` and `/tmp/baby-steps-flash-card-mobile.png`.
- Files touched: index.html, styles.css, app.js, context/progress_tracker.md
- Technical decisions:
  - Added the flash-card surface inside the existing chord/progression console and kept it visible only for the Chords palette.
  - Used the existing `playMidiNotes()` path for playback instead of adding another audio system.
  - Represented the first card as a small data object with test modes so future cards can change the prompt surface based on whether the learner is being tested on ear, shape, or notation.
  - Interpreted the example as a compact right-hand plagal cadence resolving to C: `F/C -> C`, with the landing chord in C major root position.

## Session Completion - 2026-06-11

- Milestone: Remove extra mobile piano and chord-map surfaces
- Status: Completed and deployed to production.
- Clean check: `npm run check`; focused Playwright mobile smoke at `http://127.0.0.1:3010/?v=mobile-single-piano-20260611a` verified the mobile page has 37 real `#keyboard .piano-key` elements, 0 `.mobile-sticky-key` elements, no `#mobileTheoryReadout`/`.mobile-theory-readout`, no `#mobileStickyFeedback`/`.mobile-sticky-feedback`, the original keyboard dock is sticky on mobile, the chord table remains unobstructed, no horizontal overflow occurs, and no page errors were reported; screenshot `/tmp/baby-mobile-single-piano.png`; `npx vercel@latest --prod --yes` deployed `dpl_35Gbs2G4zFKencBWzu3X2CyUA8mP`; `npx vercel@latest inspect baby-steps-piano-16nbffsh4-buddhacoders.vercel.app` reported `Ready` production target with aliases `https://baby-steps-piano.vercel.app`, `https://babystepspiano.com`, and team aliases; live Playwright mobile smoke at `https://baby-steps-piano.vercel.app/?v=mobile-single-piano-20260611a` verified the same single-piano/no-extra-card behavior with no overlap, no horizontal overflow, and no page errors; screenshot `/tmp/baby-mobile-single-piano-live.png`.
- Files touched: index.html, styles.css, app.js, context/progress_tracker.md
- Technical decisions:
  - Removed the added chord-map card under the original piano.
  - Removed the added sticky mini-piano/feedback surface.
  - Kept only the original keyboard visible on mobile and made that existing keyboard dock sticky instead of creating duplicate piano UI.

## Session Completion - 2026-06-11

- Milestone: Mobile mini piano neutral state
- Status: Completed and deployed to production.
- Clean check: `npm run check`; focused Playwright mobile smoke at `http://127.0.0.1:3010/?v=mobile-neutral-piano-20260611a` verified that the sticky mini piano has 37 keys, shows 0 active keys before tapping a chord, lights 3 keys during `Csus2` playback, returns to 0 active keys after playback ends, keeps the active chord cell unobstructed, has no horizontal overflow, and reports no page errors; screenshot `/tmp/baby-mobile-neutral-piano.png`; `npx vercel@latest --prod --yes` deployed `dpl_GTma4ucUjRjMt6scxSMuRtCwG9uR`; `npx vercel@latest inspect baby-steps-piano-4wu9nxixo-buddhacoders.vercel.app` reported `Ready` production target with aliases `https://baby-steps-piano.vercel.app`, `https://babystepspiano.com`, and team aliases; live Playwright mobile smoke at `https://baby-steps-piano.vercel.app/?v=mobile-neutral-piano-20260611a` verified the same neutral-active-neutral mini piano behavior with no overlap, no horizontal overflow, and no page errors; screenshot `/tmp/baby-mobile-neutral-piano-live.png`.
- Files touched: app.js, context/progress_tracker.md
- Technical decisions:
  - Removed the fallback/reference highlight from the mobile sticky mini piano so it no longer appears to keep the first chord or selected chord actively playing.
  - Kept the sticky text/chips as the remembered selection while reserving mini-key highlights for actual playback or active press state.

## Session Completion - 2026-06-11

- Milestone: Mobile sticky piano feedback
- Status: Completed and deployed to production.
- Clean check: `npm run check`; focused Playwright mobile smoke at `http://127.0.0.1:3010/?v=mobile-sticky-piano-20260611a` verified that after scrolling to the chord table the sticky feedback strip includes a 37-key mini piano, lights three active mini keys for `Csus2`, keeps the active chord cell unobstructed, has no horizontal overflow, and reports no page errors; screenshot `/tmp/baby-mobile-sticky-piano.png`; `npx vercel@latest --prod --yes` deployed `dpl_9SsCKFjy5hz415y8n7YcHWMpw9JQ`; `npx vercel@latest inspect baby-steps-piano-4czhtdlgq-buddhacoders.vercel.app` reported `Ready` production target with aliases `https://baby-steps-piano.vercel.app`, `https://babystepspiano.com`, and team aliases; live Playwright mobile smoke at `https://baby-steps-piano.vercel.app/?v=mobile-sticky-piano-20260611a` verified the sticky mini piano has 37 keys, lights three active keys for `Csus2`, does not overlap the active chord cell, has no horizontal overflow, and reports no page errors; screenshot `/tmp/baby-mobile-sticky-piano-live.png`.
- Files touched: app.js, styles.css, context/progress_tracker.md
- Technical decisions:
  - Added a non-interactive mini keyboard inside the sticky mobile feedback strip instead of duplicating real `.piano-key` controls.
  - Mirrored the existing keyboard highlight lifecycle into the mini keyboard so visible phone feedback follows playback and chord previews.
  - Kept the full top keyboard/readout available while making lower-page chord work preserve immediate piano visual feedback.

## Session Completion - 2026-06-11

- Milestone: Mobile persistent feedback strip
- Status: Completed and deployed to production.
- Clean check: `npm run check`; focused Playwright mobile smoke at `http://127.0.0.1:3010/?v=mobile-sticky-feedback-20260611b` verified that after scrolling to the chord table the `Now hearing` feedback strip remains sticky at the top of the viewport, the active chord cell is not overlapped, tapping a chord updates the strip from `C` to `Csus2`, the strip `Hear` button works, no horizontal overflow occurs, and no page errors were reported; screenshot `/tmp/baby-mobile-sticky-feedback.png`; `npx vercel@latest --prod --yes` deployed `dpl_69cCZZwE7DUfYx6sHxbeheQ1y9Y5`; `npx vercel@latest inspect baby-steps-piano-5mi32p582-buddhacoders.vercel.app` reported `Ready` production target with aliases `https://baby-steps-piano.vercel.app`, `https://babystepspiano.com`, and team aliases; live Playwright mobile smoke at `https://baby-steps-piano.vercel.app/?v=mobile-sticky-feedback-20260611b` verified the sticky strip updates after a chord tap, does not overlap the active table cell, has no horizontal overflow, and reports no page errors; screenshot `/tmp/baby-mobile-sticky-feedback-live.png`.
- Files touched: index.html, styles.css, app.js, context/progress_tracker.md
- Technical decisions:
  - Changed the mobile feedback solution from a bottom-fixed bar to a sticky top strip so it stays visible without covering table controls.
  - Reused the existing `currentStudyContext` and mobile theory actions instead of adding a separate mobile state model.
  - Kept the full keyboard/readout at the top, but gave lower-page chord/progression work a persistent compact status surface.

## Session Completion - 2026-06-11

- Milestone: Mobile theory-first keyboard readout
- Status: Completed and deployed to production.
- Clean check: `npm run check`; Playwright mobile audit at `http://127.0.0.1:3010/?v=mobile-theory-20260611a` verified a 390px viewport has no horizontal page overflow and captured `/tmp/baby-mobile-compose.png`, `/tmp/baby-mobile-drawer.png`, and `/tmp/baby-mobile-theory.png`; functional Playwright smoke verified `#mobileTheoryReadout` is visible, `Hear notes` updates the chord display, tapping a progression switches the readout to `Progression map`, and no page errors occurred; `npx vercel@latest --prod --yes` deployed `dpl_53qwhy9VA95xqKsxdvXU8654XAcY`; `npx vercel@latest inspect baby-steps-piano-aete9y7sx-buddhacoders.vercel.app` reported `Ready` production target with aliases `https://baby-steps-piano.vercel.app`, `https://babystepspiano.com`, and team aliases; live Playwright mobile audit at `https://baby-steps-piano.vercel.app/?v=mobile-theory-20260611a` verified no horizontal page overflow and captured the updated phone screenshot.
- Files touched: index.html, styles.css, app.js, context/progress_tracker.md
- Technical decisions:
  - Added a phone-only theory readout below the keyboard dock so chord tones and progression steps become the primary mobile touch surface.
  - Kept the piano visible as a compact visual map on phones instead of turning it into a horizontal-scroll playing surface.
  - Preserved existing desktop/tablet keyboard behavior by hiding the readout outside the mobile breakpoint.

## Session Completion - 2026-06-11

- Milestone: Production deploy for mobile Compose polish
- Status: Completed.
- Clean check: `npm run check`; `npx vercel@latest --prod --yes` deployed `dpl_DA6sgfRE6wmjuHgdweCL23XJFvU4`; `npx vercel@latest inspect baby-steps-piano-mytulvrz4-buddhacoders.vercel.app` reported `Ready` production target with alias `https://baby-steps-piano.vercel.app`; live Playwright mobile audit at `https://baby-steps-piano.vercel.app/?v=mobile-fix-20260611b` verified a 390px viewport has no horizontal page overflow, the `Chords in C Major` label is below the chord-view switch instead of overlapping it, and the Quick Controls drawer still fits the viewport; screenshot `/tmp/baby-mobile-compose.png`.
- Files touched: context/progress_tracker.md
- Technical decisions:
  - Deployed the current linked Vercel project so the public phone URL reflects the already-verified local mobile CSS fix.
  - Continued using `https://baby-steps-piano.vercel.app` as the public testing URL because deployment-specific team URLs are protected.

## Session Completion - 2026-06-11

- Milestone: Mobile Compose header polish
- Status: Completed.
- Clean check: `npm run check`; Playwright at `http://127.0.0.1:3010/?v=mobile-audit-20260610` verified a 390px mobile viewport has no horizontal page overflow, the chord-mode switch and `Chords in C Major` title no longer overlap, the Quick Controls drawer fits the viewport, and the mobile Controls handle no longer cuts through the palette header; screenshots `/tmp/baby-mobile-compose.png`, `/tmp/baby-mobile-drawer.png`, and `/tmp/baby-mobile-theory.png`.
- Files touched: styles.css, context/progress_tracker.md
- Technical decisions:
  - Added a late mobile override after the Chord View Switcher styles so the mobile layout wins the cascade.
  - Stacked the chord-mode switch and active palette title on phones while keeping desktop/tablet layout unchanged.
  - Changed the mobile quick-controls rail into a compact bottom-right handle so it remains accessible without covering primary learning controls.

## Session Completion - 2026-06-08

- Milestone: User-facing Modes copy correction
- Status: Completed.
- Clean check: `npm run check`; Playwright at `http://localhost:3001/?v=20260608i` verified the Modes panel now speaks to a cold first-time learner, removes design-conversation/meta phrases such as `Ask: different from what?`, `reusable question`, and fill-in-the-blank prompts, replaces the title with `Keep C home. Change the feeling.`, shows plain comparison cards for Dorian, Phrygian, Lydian, and Mixolydian, and reports no browser console errors; screenshot `/tmp/baby-steps-modes-user-facing-copy.png`.
- Files touched: index.html, app.js, context/progress_tracker.md
- Technical decisions:
  - Rewrote Modes copy as direct in-app guidance for a learner with no chat context.
  - Removed design-process language and made the comparison pattern implicit through concrete row examples.
  - Updated title rendering so key placeholders are replaced everywhere, including panel headings.

## Session Completion - 2026-06-08

- Milestone: Modes comparison-pattern correction
- Status: Completed.
- Clean check: `npm run check`; Playwright at `http://localhost:3001/?v=20260608g` verified the Modes panel now teaches the reusable `different from what?` comparison question, shows four comparisons instead of centering the whole lesson on Dorian, keeps C Dorian spelling as `Eb` and `Bb`, and reports no browser console errors; screenshot `/tmp/baby-steps-mode-compare-pattern.png`.
- Files touched: index.html, styles.css, app.js, context/progress_tracker.md
- Technical decisions:
  - Reframed Modes around a transferable beginner question: compare the mode to major/minor and identify the note that changed.
  - Kept Dorian vs minor as one example alongside Phrygian vs minor, Lydian vs major, and Mixolydian vs major.
  - Made the comparison grid responsive so teaching panels can support more than three contrast examples without crowding.

## Session Completion - 2026-06-07

- Milestone: Compare-first concept teaching panels
- Status: Completed.
- Clean check: `npm run check`; Playwright at `http://localhost:3001/?v=20260608f` verified the Modes panel directly answers the C minor vs C Dorian distinction (`C natural minor has Ab`; `C Dorian has A`), C Dorian row still displays `Eb` and `Bb`, Pentatonic and Borrowed panels include comparison teaching, and no browser console errors occurred; screenshot `/tmp/baby-steps-mode-compare-teaching.png`.
- Files touched: index.html, styles.css, app.js, context/progress_tracker.md
- Technical decisions:
  - Added a reusable comparison strip to contextual teaching panels so concepts are explained against familiar neighboring ideas rather than isolated jargon.
  - Made Modes dynamically name the key-specific changed notes for natural minor, Dorian, and Lydian.
  - Generalized comparison teaching across Arpeggios, Pentatonic, Color, Secondary Dominants, Borrowed Chords, and Substitution, not only the Dorian example.

## Session Completion - 2026-06-07

- Milestone: Context-aware console title and beginner Modes intuition
- Status: Completed.
- Clean check: `npm run check`; Playwright at `http://localhost:3001/?v=20260608e` verified the console title changes from `Think in chords.` to `Think in keys.` for Circle of Fifths, `Think in musical weather.` for Modes, `Think in simple melodies.` for Pentatonic, and `Think in borrowed moods.` for Borrowed; verified revised Modes copy uses home-note/weather intuition, C Dorian now displays `Eb` and `Bb`, and no browser console errors occurred; screenshot `/tmp/baby-steps-contextual-header-modes.png`.
- Files touched: index.html, app.js, context/progress_tracker.md
- Technical decisions:
  - Added a contextual console-title helper so the header follows the selected chord mode or palette tab instead of staying hard-coded to chords.
  - Rewrote Modes teaching copy around early-learner intuition: keep the same home note, change one nearby note, hear the emotional weather change.
  - Added row-level flat spelling for flat-leaning modes so C Dorian, Phrygian, and Mixolydian display beginner-friendlier note names.

## Session Completion - 2026-06-07

- Milestone: Palette teaching copy and framework-subtlety correction
- Status: Completed.
- Clean check: `npm run check`; Browser verification at `http://localhost:3001/?v=20260608d` checked the revised Modes panel and all non-scale teaching tabs; each teaching tab shows three concrete learner-facing cards, hides Progression Palette and Scales Studio, exposes no `Touch`, `Notice`, or `Transfer` framework labels, and reports no browser console errors; screenshot `/tmp/baby-steps-revised-modes-panel.png`.
- Files touched: index.html, styles.css, app.js, context/progress_tracker.md
- Technical decisions:
  - Removed internal pedagogy-stage labels from the app interface and made the framework implicit in the experience.
  - Rewrote Modes copy around a practical adult-beginner mental model: one home note, chord fit, sound clue, and a C major to C Lydian comparison.
  - Reworked all contextual teaching panels to use concrete musical prompts: use case, listening cue, try-now action, and a short transfer rule.

## Session Completion - 2026-06-07

- Milestone: Contextual palette teaching panels
- Status: Completed.
- Clean check: `npm run check`; Browser verification at `http://localhost:3001/?v=20260608c` checked Chords, Scales, Arpeggios, Modes, Pentatonic, Color, Secondary, Borrowed, and Substitution tabs: Chords shows Progression Palette only, Scales shows Scales Studio only, every other tested palette tab hides Progression Palette and shows its own contextual teaching panel; no browser console errors; screenshot `/tmp/baby-steps-arpeggio-teaching-panel.png`.
- Files touched: index.html, styles.css, app.js, context/progress_tracker.md
- Technical decisions:
  - Changed the lower console companion surface from a Scales-only exception into a tab-aware learning panel router.
  - Kept Progression Palette scoped to the Chords tab so non-progression concepts do not inherit unrelated teaching content.
  - Added compact Baby Steps teaching panels for Arpeggios, Modes, Pentatonic, Color, Secondary Dominants, Borrowed Chords, and Substitution, then revised them to keep the teaching framework implicit rather than exposed as app copy.

## Session Completion - 2026-06-07

- Milestone: Chord mode arpeggio transition sound
- Status: Completed.
- Clean check: `npm run check`; Playwright audio instrumentation at `http://localhost:3001/?v=20260608b` verified the Chord Palette to Circle of Fifths transition schedules one quiet piano arpeggio through `playMidiNotes` with notes `C4 E4 G4 C5`, `velocity: 0.28`, `hold: 0.28`, `sequenceSpacingSeconds: 0.086`, `asChord: false`, and no page or console errors.
- Files touched: app.js, index.html, context/progress_tracker.md
- Technical decisions:
  - Lowered the chord-mode transition sound volume and moved it to a warmer octave.
  - Changed the transition from a quick scale-like glissando into a short major-triad arpeggio so it feels more elegant and piano-native.
  - Kept the sound on the shared `playMidiNotes()` path with keyboard highlighting disabled so it remains an audible mode cue, not a visible lesson event.

## Session Completion - 2026-06-07

- Milestone: Non-scale scalar palette row-label fix and preview refresh
- Status: Completed.
- Clean check: `npm run check`; Playwright at `http://localhost:3001` verified Modes, Pentatonic, and Color row labels use standard horizontal row buttons with no split-arrow class, no split cues, and normal word wrapping; Scales keeps the split-arrow affordance; refreshed the visible in-app preview with `app.js?v=20260608a`; screenshot `/tmp/baby-steps-all-non-scale-labels-fixed.png`
- Files touched: index.html, styles.css, context/progress_tracker.md
- Technical decisions:
  - Added a CSS guard so non-split row labels do not break inside words.
  - Bumped local app and stylesheet query versions so the in-app browser does not keep stale scalar-table rendering assets.

## Session Completion - 2026-06-07

- Milestone: Modes row-label layout fix
- Status: Completed.
- Clean check: `npm run check`; Playwright at `http://localhost:3001` verified Modes row labels render horizontally without split-arrow styling, Scales row labels still retain the split-arrow playback affordance, and no page or console errors occurred; screenshot `/tmp/baby-steps-modes-row-labels-horizontal.png`
- Files touched: app.js, context/progress_tracker.md
- Technical decisions:
  - Scoped the special split-row button class to the Scales palette only, so Modes, Pentatonic, and Color rows use the standard horizontal row-label layout.

## Session Completion - 2026-06-07

- Milestone: Palette title jazz styling
- Status: Completed.
- Clean check: `npm run check`; Playwright at `http://localhost:3001` verified `Scales in E` is right-aligned flush with the table header, uses the `Jazz LET`/Urbanist display font stack, renders at title size, uses green jazz-club color, and has no page or console errors; screenshot `/tmp/baby-steps-scale-title-jazz-right.png`
- Files touched: styles.css, context/progress_tracker.md
- Technical decisions:
  - Reworked the palette header as a two-column grid so the mode switch stays left and the active palette title becomes a right-justified headline.
  - Used the existing loaded font system plus `Jazz LET` as an optional local display face rather than adding another remote font dependency.

## Session Completion - 2026-06-07

- Milestone: Scales Studio direction control
- Status: Completed.
- Clean check: `npm run check`; Playwright at `http://localhost:3001` verified the new `#scaleDirectionSelect`, C Major 1-octave right-hand Up plans `C4 D4 E4 F4 G4 A4 B4 C5`, Down plans `C5 B4 A4 G4 F4 E4 D4 C4`, both-hands parallel Down plans `C4+C5` through `C3+C4`, Play Scale reports the down path in `#scaleOutput`, and no page or console errors occurred; screenshot `/tmp/baby-steps-scale-studio-direction-v2.png`
- Files touched: index.html, styles.css, app.js, context/progress_tracker.md
- Technical decisions:
  - Added an explicit Direction control to Scales Studio so Studio playback has the same up/down agency as the split scale-palette row labels.
  - Extended `buildScalePlaybackPlan()` with direction-aware note and fingering paths for one-hand scales and both-hands parallel scales.

## Session Completion - 2026-06-07

- Milestone: Scales Studio tonic syncs scale palette
- Status: Completed.
- Clean check: `npm run check`; Playwright at `http://localhost:3001` verified changing `#scaleRootSelect` to D updates `#keySelect`, the scale palette title to `Scales in D`, and the Major row notes to `D E F# G A B C# D`; changing to F# also rerenders the palette with no page or console errors; screenshot `/tmp/baby-steps-scale-tonic-sync.png`
- Files touched: app.js, context/progress_tracker.md
- Technical decisions:
  - Routed Scales Studio tonic changes through the existing `setRootContext()` path so the scale grid, global key, progression focus, and related learning panels stay synchronized.

## Session Completion - 2026-06-07

- Milestone: Contextual Scales Studio and split scale-row playback
- Status: Completed.
- Clean check: `npm run check`; Playwright at `http://localhost:3001` verified Scales tab hides `#progressionPalettePanel`, shows `#scaleStudioPanel` inside the console, Chords restores the Progression Palette and hides Scales Studio, the old lower-page Scales Studio is gone, the Major row left-half click plays high-to-low resolving on C3, the right-half click plays low-to-high resolving on C4, and no page or console errors occurred; screenshot `/tmp/baby-steps-scales-studio-contextual-v2.png`
- Files touched: index.html, styles.css, app.js, context/progress_tracker.md
- Technical decisions:
  - Moved Scales Studio into the same console slot as the Progression Palette and made the two panels mutually exclusive based on the active palette tab.
  - Kept the quick scale-table row interaction simple: left side of the scale name plays descending, right side plays ascending.
  - Reworked Scales Studio as a compact control panel for deeper scale options without keeping a second always-visible form lower on the page.

## Session Completion - 2026-06-07

- Milestone: Move Body Beat into Quick Controls drawer
- Status: Completed.
- Clean check: `npm run check`; Playwright at `http://localhost:3001` verified `#bodyBeatPanel` now lives inside `#keyCenterDrawer`, is no longer present in the main console, the old duplicate `#sessionHapticBtn` is gone, the drawer panel is visible when Controls opens, and the simulator path still reaches Ready/Armed/Ready without page errors; screenshot `/tmp/baby-steps-body-beat-in-drawer.png`
- Files touched: index.html, styles.css, app.js, context/progress_tracker.md
- Technical decisions:
  - Moved the existing Body Beat panel into Quick Controls instead of duplicating it, preserving the same IDs and state machine.
  - Removed the separate small drawer haptic button now that the full Body Beat control surface lives in the drawer.
  - Added drawer-specific compact Body Beat styling so the wearable controls remain a utility surface rather than main-page learning content.

## Session Completion - 2026-06-07

- Milestone: Progression hand icon orientation
- Status: Completed.
- Clean check: `npm run check`; Playwright at `http://localhost:3001` verified the hand selector order is left then right, the left option uses the mirrored left-hand icon, the right option uses the original right-hand icon, and no page errors occurred; screenshot `/tmp/baby-steps-hand-icons-left-right.png`
- Files touched: index.html, styles.css, context/progress_tracker.md
- Technical decisions:
  - Kept the selector data order as left hand then right hand, and corrected the visual icon orientation so the left-side control looks like the left hand.

## Session Completion - 2026-06-07

- Milestone: Quick Controls mode-pill centering
- Status: Completed.
- Clean check: `npm run check`
- Files touched: styles.css, context/progress_tracker.md
- Technical decisions:
  - Made workspace mode pills explicit inline-flex controls with centered alignment, stable minimum height, and centered text so drawer tabs do not depend on browser button defaults.

## Session Completion - 2026-06-07

- Milestone: Circle of Fifths tab label correction
- Status: Completed.
- Clean check: `npm run check`
- Files touched: index.html, context/progress_tracker.md
- Technical decisions:
  - Renamed the visible chord-mode tab from `Circle` to `Circle of Fifths` to match the actual learning surface and existing hidden select label.

## Session Completion - 2026-06-07

- Milestone: MRT2 Progression Worlds timing and mix correction
- Status: Completed after user preview feedback that the first loop felt too slow and too loud.
- Clean check: `npm run check`; Playwright smoke on `http://localhost:3001` verified the updated `world-bossa` asset path loaded with HTTP 200, output text reported `2 bars at 80 BPM`, manifest duration is 6 seconds, and the app now references `2bar` loop files. Font errors in the smoke were caused by the test's cache-bypass request header against Google Fonts, not by the app audio path.
- Files touched: app.js, assets/progression-worlds/manifest.json, assets/progression-worlds/*.wav, context/progress_tracker.md
- Technical decisions:
  - Regenerated progression-world assets at the app's normal two-beats-per-chord palette timing instead of one chord per full bar.
  - Reduced progression-world playback volume from 0.72 to 0.42 so the AI bed sits behind the learning surface.

## Session Completion - 2026-06-07

- Milestone: MRT2 Progression Worlds loop proof
- Status: Completed for a first in-app loopable backing-bed slice; expanded keys/progressions and Web Audio crossfade remain future work.
- Clean check: `npm run check`; Playwright smoke on `http://localhost:3001` verified `world-bossa` and `world-gospel` style options, C `I-V-vi-IV (Anthem)` loop success text, HTTP 200 WAV asset loading, incompatible-key guard text, screenshot `/tmp/baby-steps-progression-world-loop.png`, and no page errors. Console retained the existing Tone autoplay warnings.
- Files touched: index.html, app.js, assets/progression-worlds/manifest.json, assets/progression-worlds/*.wav, context/progress_tracker.md
- Technical decisions:
  - Kept MRT2 as an asset-generation/progression-world layer rather than replacing the existing Tone/RNBO/sample piano engine.
  - Scoped the first app integration to generated, verified local loop-fade assets for C `I-V-vi-IV (Anthem)` only.
  - Added world styles to the existing progression style selector and fail-closed when a selected key/progression has no generated loop asset.

## Session Completion - 2026-06-07

- Milestone: Body Beat wearable haptics frontend slice
- Status: Completed for app-side simulator and custom BLE protocol client; physical wearable validation remains blocked until a compatible firmware/device exists.
- Clean check: `npm run check`; Playwright smoke on `http://localhost:3000` verified Body Beat `Disconnected -> Ready -> Armed -> Locked -> Ready`, simulator pulse activity `pulseCount: 2`, screenshot `/tmp/baby-steps-body-beat.png`, and no page/console errors.
- Files touched: index.html, app.js, styles.css, context/progress_tracker.md
- Technical decisions:
  - Added Body Beat as a frontend-only progressive enhancement beside the existing metronome, without backend, dependency, persistence, or audio-engine changes.
  - Used a fail-closed state machine: the app only shows `Locked` after an acknowledgement, runs a watchdog, stops on sync loss/disconnect/bad telemetry, and keeps Bluetooth as a command channel rather than a beat-by-beat pulse stream.
  - Added a built-in timing simulator that exercises the same app protocol as the future wearable path, so UI and safety behavior can be tested before hardware exists.

## Session Completion - 2026-06-07

- Milestone: Haptic control Soundbrenner direct attempt
- Status: Completed for app-side direct haptic attempt; real Soundbrenner vibration remains unverified until a physical device can be selected in a Web Bluetooth-capable browser.
- Clean check: `npm run check`; Playwright smoke on `http://localhost:3000` verified the primary Body Beat action is `Haptic`, the Quick Controls `Haptic` button exists, `window.__babyStepsBodyBeat.connectHaptic` is exposed, simulator pulse activity still works, screenshot `/tmp/baby-steps-haptic-control.png`, and no page/console errors.
- Files touched: index.html, app.js, styles.css, context/progress_tracker.md
- Technical decisions:
  - Changed the wearable UI from generic pairing language to a direct `Haptic` action.
  - Added a Soundbrenner/Pulse/Core Web Bluetooth request path using name filters and the standard BLE Immediate Alert service as the only browser-visible generic vibration route.
  - Kept failure explicit: if the selected device does not expose a controllable vibration characteristic, Baby Steps reports that the device paired but did not expose browser-controllable haptics.

## Planning Session - 2026-06-03

- Milestone: Milestone 4 cross-device auth/profile readiness plan
- Status: Planned.
- Clean check: `npm run check`; Playwright local smoke on PORT=3001 verified 37-key keyboard, seeded lesson-stack card persisted after refresh, profile/badge DOM rendered with a fake signed-in user, signed-out profile stayed hidden after reload, and no console/page errors were reported.
- Files touched: IMPLEMENTATION_TODO.md, AI_AGENT_HANDOFF.md, context/project_overview.md, context/architecture.md, context/ai_workflow_rules.md, context/ui_context.md, context/progress_tracker.md
- Technical decisions:
  - Updated the validated project context from the completed Feel Layer slice to the cross-device Supabase Google sign-in goal.
  - Made localStorage fallback a hard invariant while allowing Milestone 4 work to touch Supabase client code, migration SQL, runtime config, profile UI, and cloud sync re-rendering.
  - Defined the required signed-in payload as progress, concept mastery, artifact attempts, coach threads, lesson stack, and badges.

## Session Completion - 2026-05-30 22:52 EDT

- Milestone: decoder wheel visual sync only
- Status: Completed
- Clean check: `npm run check; Playwright screenshot /tmp/baby-steps-decoder-wheel-only.png on PORT=3001`
- Files touched: index.html, styles.css, app.js, context/*.md
- Technical decisions:
  - Limited Baby Steps integration to the matching decoder wheel panel only; removed the standalone artifact's visible readout, progression, and research sections from Baby Steps.

## Session Completion - 2026-05-30 22:53 EDT

- Milestone: decoder wheel scope correction
- Status: Completed
- Clean check: `npm run check; Playwright screenshot /tmp/baby-steps-decoder-wheel-only-v2.png on PORT=3001`
- Files touched: index.html, styles.css, app.js, context/progress_tracker.md
- Technical decisions:
  - Kept Baby Steps changes to a visible decoder wheel panel only, with no standalone readout, progression, or research sections displayed.

## Session Completion - 2026-06-01 00:02 EDT

- Milestone: Baby Steps Feel Layer first pass
- Status: Completed
- Clean check: `npm run check; Playwright desktop and mobile render checks on PORT=3001`
- Files touched: app.js, styles.css, context/project_overview.md, context/architecture.md, context/ai_workflow_rules.md, context/ui_context.md, context/progress_tracker.md
- Technical decisions:
  - Implemented the Feel Layer as frontend-only CSS tokens/classes and small app.js feedback helpers, preserving the audio stack and scheduling semantics.

## Session Completion - 2026-06-01 00:19 EDT

- Milestone: Feel Layer keyboard and home overlay polish
- Status: Completed
- Clean check: `npm run check; Playwright home-overlay render check on PORT=3001`
- Files touched: app.js, styles.css, context/progress_tracker.md
- Technical decisions:
  - Removed transform-based active-key movement to prevent top gaps and replaced the going-home radial buttons with a stable two-column popover so hover cannot override positioning.

## Session Completion - 2026-06-01 00:21 EDT

- Milestone: Clean key shading overlays
- Status: Completed
- Clean check: `npm run check; Playwright key-shading screenshot on PORT=3001`
- Files touched: styles.css, context/progress_tracker.md
- Technical decisions:
  - Made key highlight overlays full-height and non-competing: active, used-note, and chord-shift diff states now use clean solid washes instead of top-highlight gradients, striped dithering, or transform movement.

## Session Completion - 2026-06-01 00:23 EDT

- Milestone: Hide successful audio status
- Status: Completed
- Clean check: `npm run check; in-app browser audioStatus hidden=true with no console errors`
- Files touched: app.js, context/progress_tracker.md
- Technical decisions:
  - Normal ready/active audio states no longer render user-facing copy; only loading, compatibility warnings, RNBO fallback, and error states show the audio status line.

## Session Completion - 2026-06-01 00:30 EDT

- Milestone: Header controls and palette tab affordance polish
- Status: Completed
- Clean check: `npm run check; Playwright 652px viewport screenshot /tmp/baby-steps-controls-tabs-fixed.png; in-app browser reload no console errors`
- Files touched: styles.css, context/progress_tracker.md
- Technical decisions:
  - Made sign-in a quiet utility link, moved Quick Controls into a fixed right-edge handle with a partial overlay drawer, and gave palette tabs explicit bordered chip affordances.

## Session Completion - 2026-06-01 00:33 EDT

- Milestone: Progression explanation attention cue
- Status: Completed
- Clean check: `npm run check; Playwright progression explanation update screenshot /tmp/baby-steps-progression-explain-update.png; in-app browser reload no console errors`
- Files touched: app.js, styles.css, context/progress_tracker.md
- Technical decisions:
  - Progression card selection now re-cues the explanation panel with an updating class, Now studying label, stronger accent border, and subtle sheen/pulse so users notice the content changed.

## Session Completion - 2026-06-01 00:38 EDT

- Milestone: Quick Controls side-tab toggle
- Status: Completed
- Clean check: `npm run check; in-app browser clicked Quick Controls tab open and closed, verified close button count 0 and no console errors; screenshot /tmp/baby-steps-quick-controls-toggle.png`
- Files touched: index.html, app.js, styles.css, context/progress_tracker.md
- Technical decisions:
  - Quick Controls now uses the persistent side tab as the single open-close toggle; the redundant drawer Close button was removed and the tab updates aria-expanded and aria-label for each state.

## Session Completion - 2026-06-01 00:41 EDT

- Milestone: Stable full-width palette tab row
- Status: Completed
- Clean check: `npm run check; in-app browser switched from Chords to Substitution, verified palette tab box remained full-width at the same left edge/width with no console errors; screenshot /tmp/baby-steps-palette-tabs-stable.png`
- Files touched: styles.css, context/progress_tracker.md
- Technical decisions:
  - Palette tabs now live in a dedicated full-width grid row below the chord mode/context label, so longer selected labels no longer push or resize the tab bank.

## Session Completion - 2026-06-01 00:51 EDT

- Milestone: Chord view segmented switcher
- Status: Completed
- Clean check: `npm run check; Playwright clean browser clicked Palette/Circle/Cadences and verified each view toggles with no console errors; in-app preview refreshed with app.js/styles.css v20260601a; screenshot /tmp/baby-steps-chord-mode-switcher.png`
- Files touched: index.html, app.js, styles.css, context/progress_tracker.md
- Technical decisions:
  - Replaced the visible native chord-view select with a centered three-option segmented control that matches the palette tab language while keeping the hidden native select synchronized for existing state logic.

## Session Completion - 2026-06-01 00:55 EDT

- Milestone: Trim console intro copy
- Status: Completed
- Clean check: `npm run check; in-app browser refreshed and verified heading Think in chords with old copy removed and no console errors; Playwright screenshot /tmp/baby-steps-trimmed-console-copy.png`
- Files touched: index.html, styles.css, context/progress_tracker.md
- Technical decisions:
  - Reduced the Piano Thinking Space intro from scaffold-style explanatory copy to a single quiet app-surface heading so the controls and keyboard carry the interaction.

## Session Completion - 2026-06-01 00:58 EDT

- Milestone: Compact non-drag Quick Controls tab
- Status: Completed
- Clean check: `npm run check; Playwright 816px and 652px screenshots verified Controls tab no longer overlaps keyboard, glyph count 0, no console errors; in-app preview refreshed with styles.css v20260601c`
- Files touched: index.html, styles.css, context/progress_tracker.md
- Technical decisions:
  - Shrank the Quick Controls side handle, shortened the visible label to Controls, removed the drag-looking glyph, and repositioned it below the keyboard area while preserving the existing toggle behavior.

## Session Completion - 2026-06-01 01:23 EDT

- Milestone: Draggable Quick Controls tab
- Status: Completed
- Clean check: `npm run check; Playwright drag/click test verified Controls tab moves vertically, does not open while dragging, still toggles on click, persists saved top after reload, and starts below keyboard; in-app preview refreshed with app.js/styles.css v20260601d`
- Files touched: index.html, app.js, styles.css, context/progress_tracker.md
- Technical decisions:
  - Made the Quick Controls side tab truly draggable with a subtle grip, viewport-clamped vertical movement, saved position, and drag-click suppression while preserving click-to-toggle behavior.

## Session Completion - 2026-06-01 01:28 EDT

- Milestone: Smooth chord mode transitions
- Status: Completed
- Clean check: `npm run check; Playwright mode-switch test verified Palette/Circle/Cadences transition classes activate and clean up, final views land correctly, no console errors; in-app preview refreshed with app.js/styles.css v20260601e; screenshot /tmp/baby-steps-smooth-mode-transition.png`
- Files touched: index.html, app.js, styles.css, context/progress_tracker.md
- Technical decisions:
  - Wrapped chord mode changes in a console height transition and soft incoming-view animation, with reduced-motion fallback, so switching between Palette, Circle, and Cadences no longer hard-jumps the layout.

## Session Completion - 2026-06-01 01:39 EDT

- Milestone: Audio engine fail-safe hardening
- Status: Completed
- Clean check: `npm run check; normal Playwright load verified 13 sample resources, hidden audio status, and no sample-engine failure; forced-sample-failure Playwright test verified resilient fallback tone activates, click still works, and no sample-engine-failed/reload-to-retry copy appears; in-app preview refreshed with app.js v20260601f`
- Files touched: index.html, app.js, context/progress_tracker.md
- Technical decisions:
  - Tone sampler failures no longer poison the local sample status, terminal decoded-sample preload failure now activates a WebAudio emergency fallback tone, HTML media playback failures fall back to the same tone path, and the scary sample-engine-failed status only appears when no fallback audio path is available.

## Session Completion - 2026-06-01 01:52 EDT

- Milestone: Premium chord mode transition polish
- Status: Completed
- Clean check: `npm run check; in-app Browser mode-switch verification confirmed outgoing ghost layer, incoming view animation, height transition cleanup, final Palette/Circle/Cadences states, and app.js/styles.css v20260601g; screenshot /tmp/baby-steps-premium-mode-transition.png`
- Files touched: index.html, app.js, styles.css, context/progress_tracker.md
- Technical decisions:
  - Chord mode changes now keep a temporary fading clone of the outgoing surface while the console height eases and the incoming view enters with a slower Apple-like fade/slide, making the switch visibly smoother instead of a hard swap.

## Session Completion - 2026-06-01 01:56 EDT

- Milestone: Slower chord mode transition timing
- Status: Completed
- Clean check: `npm run check; in-app Browser refreshed with app.js/styles.css v20260601h and verified transition still active at 650ms with ghost/incoming layers, then fully cleaned up after settling`
- Files touched: index.html, app.js, styles.css, context/progress_tracker.md
- Technical decisions:
  - Extended the chord mode transition timing so the outgoing ghost layer and incoming mode animation read slower and more deliberate while preserving reduced-motion behavior and cleanup.

## Session Completion - 2026-06-01 02:03 EDT

- Milestone: Chord mode glissando feedback
- Status: Completed
- Clean check: `npm run check; instrumented Playwright mode-switch test loaded app.js v20260601i, clicked between mode buttons, counted 20 oscillator starts across two glissandos, and reported zero page errors`
- Files touched: index.html, app.js, context/progress_tracker.md
- Technical decisions:
  - Chord mode changes now play a short key-aware ascending or descending glissando through the shared WebAudio master so the sound is immediate and independent of sample-loader readiness.

## Session Completion - 2026-06-02 00:27 EDT

- Milestone: Merge prep checkpoint
- Status: Completed
- Clean check: `npm run check; git diff --check; secret scan found environment-variable references only; Playwright smoke verified 37-key keyboard, chord-mode transition ghost, glissando oscillator starts, Quick Controls open/close, Theory decoder rotor and 7 hit targets, no page/console errors; forced fallback smoke blocked sample/chord assets and verified fallback oscillator playback with no scary reload-to-retry copy; screenshot /tmp/baby-steps-merge-prep-smoke.png`
- Files touched: .gitignore, .vercelignore, vercel.json, index.html, app.js, styles.css, server.js, supabase.js, theory.js, data/practice-paths.js, context/*.md
- Technical decisions:
  - Removed the Superpowers planning artifact before merge, kept durable project rules in context/, and verified the current feature branch as a stable local checkpoint before committing.

## Session Completion - 2026-06-02 01:08 EDT

- Milestone: Natural chord mode glissando
- Status: Completed
- Clean check: `npm run check; git diff --check; instrumented Playwright verified mode-switch glissando used 10 buffer-source starts and 0 oscillator starts in the normal sample-backed path, with app.js v20260602a, no page/console errors, and no keyboard highlight flicker; in-app preview refreshed`
- Files touched: index.html, app.js, context/progress_tracker.md
- Technical decisions:
  - Chord mode glissando now routes through playMidiNotes with shared sequence timing so it uses the same piano/Tone/sample engine as keyboard playback, while suppressing keyboard highlights for this UI sound.

## Session Completion - 2026-06-07

- Milestone: Generative UI merge-readiness pass
- Status: Completed
- Clean check: `npm run check; git diff --check; Playwright smoke at http://localhost:3000 verified mixed generated artifacts, chord-sequence quiz behavior, playable score rendering, and no page/console errors`
- Files touched: app.js, styles.css, context/progress_tracker.md
- Technical decisions:
  - Replayed the old `feature/generative-ui` work onto a fresh `codex/generative-ui-merge-ready` branch from current `main`, then hardened the frontend artifact system instead of changing backend APIs or adding a new model/provider.
  - Kept AI output as bounded structured artifact recipes: max three rendered artifacts per response, normalized text lengths, DOM-safe artifact IDs, validated quiz indexes, and one display-time normalization checkpoint before rendering.
  - Preserved the current deep-link `navigateToLesson` helper, saved/loaded `artifacts[]` alongside the legacy single `artifact`, routed generated board items through the existing lesson-stack board, and made non-chord artifacts safe to continue from the board.

## Session Completion - 2026-06-07

- Milestone: Combined generative UI and Body Beat merge branch
- Status: Completed
- Clean check: `npm run check; git diff --check main..HEAD; context_guard validate; Playwright smoke at http://localhost:3000 verified generated coach artifacts, chord-sequence quiz behavior, playable score rendering, Body Beat simulator ready/armed states, simulator pulse lock while metronome runs, clean stop back to ready, and no page/console errors`
- Files touched: context/progress_tracker.md
- Technical decisions:
  - Created `codex/baby-steps-combined-merge-ready` from current `main`, then merged `codex/generative-ui-merge-ready` and `codex/baby-steps-hallmark-journey` with normal merge commits and no textual conflicts.
  - Left untracked white-paper and PDF artifacts untouched so the combined feature branch stays reviewable without absorbing unrelated local files.

## Session Completion - 2026-06-07

- Milestone: Product-context paper organization
- Status: Completed
- Clean check: `pdftotext sampled all three source PDFs; context_guard validate; npm run check; git diff --check`
- Files touched: .gitignore, context/project_overview.md, context/progress_tracker.md, docs/product-context/README.md, docs/product-context/*.pdf, docs/product-context/content-manager.md, scripts/build_baby_steps_white_paper.py
- Technical decisions:
  - Stored durable pedagogy and validation papers under `docs/product-context/` as source context, not always-loaded `context/` files.
  - Added a concise product value thesis to `context/project_overview.md` so ordinary coding runs inherit the mindset without loading PDFs by default.
  - Ignored generated `output/` artifacts while keeping the white-paper builder script as source.

## Session Completion - 2026-06-07

- Milestone: Progression Palette control alignment
- Status: Completed
- Clean check: `npm run check; Playwright pixel check at http://localhost:3001 verified the Key pill and VOICING/STYLE selects share the same bottom edge with no page or console errors; screenshot /tmp/baby-steps-progression-controls-align.png`
- Files touched: styles.css, context/progress_tracker.md
- Technical decisions:
  - Replaced the mixed-height flex row with a bottom-aligned compact grid so the key pill aligns with the select boxes while VOICING and STYLE remain readable as header labels.
  - Added a narrow-screen override that stacks the controls cleanly instead of squeezing the palette header.

## Session Completion - 2026-06-07

- Milestone: Progression Palette Pop playback simplification
- Status: Completed
- Clean check: `npm run check; Playwright timing inspection at http://localhost:3001 verified C -> G -> Am -> F in Pop style now schedules four chord events total with eventCounts [1,1,1,1] and no page or console errors; screenshot /tmp/baby-steps-pop-single-chord-events.png`
- Files touched: app.js, context/progress_tracker.md
- Technical decisions:
  - Changed Pop progression-palette playback from two attacks per chord to one clear block per displayed chord.
  - Updated the Pop explanation copy so the learner hears and reads the same one-chord-one-event behavior.

## Session Completion - 2026-06-07

- Milestone: Progression Palette single-hit playback across normal styles
- Status: Completed
- Clean check: `npm run check; Playwright timing inspection at http://localhost:3001 verified 24 progression cards across plain, pop, reggae, bossa, latin, swing, and classical styles all schedule one chord event per displayed chord with no failures and no page or console errors; screenshot /tmp/baby-steps-all-progression-styles-single-events.png`
- Files touched: app.js, context/progress_tracker.md
- Technical decisions:
  - Changed the normal Progression Palette style scheduler so every displayed chord receives exactly one attack, regardless of selected normal style.
  - Kept style differences as hold/velocity/copy changes instead of repeated chord attacks, preserving the learner-facing one-chord-one-sound mapping.

## Session Completion - 2026-06-07

- Milestone: Voice-led progression rooted start
- Status: Completed
- Clean check: `npm run check; Playwright inspection at http://localhost:3001 verified voice-led I-V-vi-IV in C starts with C4-E4-G4 root position, then moves to nearby G, Am, and F voicings; all 24 progression palette items now start voice-led playback in root position with no failures and no page or console errors; screenshot /tmp/baby-steps-voice-led-rooted-start.png`
- Files touched: app.js, context/progress_tracker.md
- Technical decisions:
  - Changed shared progression voice-leading so the first chord is explicitly root position at octave 4 instead of choosing the most centered inversion.
  - Kept subsequent chords voice-led by nearest movement from the rooted first chord.

## Session Completion - 2026-06-07

- Milestone: Progression playback fingering cues
- Status: Completed
- Clean check: `npm run check; Playwright at http://localhost:3001 verified voice-led I-V-vi-IV playback shows C4-E4-G4 with left-hand fingering 5-3-1, then cleans up to zero finger badges, zero active keys, and zero active progression steps after playback; screenshot /tmp/baby-steps-progression-fingering.png`
- Files touched: app.js, context/progress_tracker.md
- Technical decisions:
  - Reused the existing keyboard finger-number badge system for progression playback instead of adding a new overlay.
  - Added left-hand chord fingering maps for progression chord highlights: single note 1, dyads 5-1, triads 5-3-1, and seventh chords 5-3-2-1.
  - Kept fingering cues tied to the same scheduled visual highlight window as each played chord so the cue appears only while the chord is sounding.

## Session Completion - 2026-06-07

- Milestone: Progression Palette hand fingering selector
- Status: Completed
- Clean check: `npm run check; Playwright at http://localhost:3001 verified the HAND toggle defaults to left, switches exclusively to right with aria-pressed state, left-hand voice-led I-V-vi-IV shows 5-3-1 on C4-E4-G4, right-hand mode shows 1-3-5, and playback cleanup removes all badges and active keys; screenshot /tmp/baby-steps-progression-hand-toggle.png`
- Files touched: index.html, styles.css, app.js, context/progress_tracker.md
- Technical decisions:
  - Added a compact two-button hand selector beside Style, defaulting to left hand to support the Left-Hand Chord Freedom path.
  - Kept the selected hand scoped to progression fingering cues only, so audio scheduling, voicing, and progression content remain stable.
  - Added right-hand chord fingering maps: single note 1, dyads 1-5, triads 1-3-5, and seventh chords 1-2-3-5.

## Session Completion - 2026-06-07

- Milestone: Progression Palette jazz and blues quality corrections
- Status: Completed
- Clean check: `npm run check; music-professor explorer reviewed progression-palette chord-quality recommendations; Playwright at http://localhost:3001 verified corrected symbols/romans for ii-V-I, minor iiø-V-i, jazz turnaround, rhythm changes, jazz loop, circle, backdoor, 12-bar blues, gospel color, and 7-3-6 with zero failures and no page or console errors; screenshot /tmp/baby-steps-jazz-progressions-corrected.png`
- Files touched: app.js, context/progress_tracker.md
- Technical decisions:
  - Made jazz-loop and turnaround cards display/hear seventh-chord grammar consistently: ii7, V7, Imaj7, vi7.
  - Updated blues progression quality so all I, IV, and V blues bars render as dominant sevenths, including the older shared 12-bar quality fallback.
  - Kept professor-approved intentional triad landings where they clarify the destination, while making notation more explicit: iiø7, V7/vi, and Imaj7 where appropriate.
  - Renamed the gospel color progression from I-iii-IV-iv to I-III-IV-iv so the label matches the chromatic major III color.

## Session Completion - 2026-06-07

- Milestone: Progression Palette tempo consistency
- Status: Completed
- Clean check: `npm run check; Playwright at http://localhost:3001 verified I-V-vi-IV, I-vi-ii-V Turnaround, and ii-V-I-vi Jazz Loop all use 2 beats per chord at 80 BPM with 1500 ms chord durations and 6000 ms totals; setTempoBpm(100) updates progression timing to 1200 ms per chord, while setBpm(140) does not silently change progression timing; screenshot /tmp/baby-steps-progression-tempo-consistency.png`
- Files touched: app.js, context/progress_tracker.md
- Technical decisions:
  - Removed the special one-beat-per-chord Turnaround rule so four-chord Progression Palette cards share a consistent learning tempo.
  - Routed Progression Palette timing through the practice tempo helper instead of directly reading the metronome-specific BPM value.
  - Updated progression explanation tempo copy to use the scheduler's actual BPM.

## Session Completion - 2026-06-07

- Milestone: Wispy progression chord-symbol feedback
- Status: Completed
- Clean check: `npm run check; Playwright at http://localhost:3001 verified progression playback shows a wispy chord-symbol label over the active key cluster, C appears with the C4-E4-G4 voice-led chord, and playback cleanup leaves zero chord labels, active keys, or fingering badges; screenshot /tmp/baby-steps-wispy-chord-label.png`
- Files touched: app.js, styles.css, context/progress_tracker.md
- Technical decisions:
  - Added a reusable wispy chord-label helper that positions the symbol over the active chord's visible key cluster.
  - Routed Progression Palette visual events through the helper so chord symbols drift upward and dissolve while the chord is sounding.
  - Kept the effect lightweight, non-interactive, and tied to existing playback cleanup so it does not add persistent UI clutter.

## Session Completion - 2026-06-07

- Milestone: Persistent progression chord-symbol smoke trail
- Status: Completed
- Clean check: `npm run check; Playwright at http://localhost:3001 verified chord smoke labels appear above the piano, persist as a progression trail, space by chord order to avoid overlap, and all disappear after playback with zero remaining labels, active keys, or fingering badges; screenshot /tmp/baby-steps-spaced-chord-smoke-trail.png`
- Files touched: app.js, styles.css, context/progress_tracker.md
- Technical decisions:
  - Changed chord smoke from per-chord self-removing puffs to a persistent progression trail that clears together at the end.
  - Positioned labels above the keyboard and spaced them by progression order so voice-led chords with similar key centers remain readable.
  - Preserved existing keyboard/fingering cleanup while allowing progression playback highlights to keep prior smoke labels until the final fade.

## Session Completion - 2026-06-08

- Milestone: AI Coach learner-facing upgrade
- Status: Completed
- Clean check: `npm run check; COACH_PROVIDER=offline API smoke on port 3002 verified no old fallback wording, a modes-specific short answer, and a renderable chord_sequence artifact; Playwright at http://localhost:3001/?v=20260608j verified the coach placeholder, Modes-aware context payload, context-button prompt, and zero console errors`
- Files touched: app.js, index.html, server.js, context/progress_tracker.md
- Technical decisions:
  - Rewrote the coach system prompt around learner-facing piano teaching: short answer, what to listen for, try it now, and one tiny practice move.
  - Added compact frontend coach context for the active screen, visible teaching panel, current palette/progression/scale settings, and practice counts instead of sending the full progress object.
  - Fixed server artifact normalization so non-sequence concept/drill artifacts survive, and sequence-like fallbacks render through the frontend-supported chord_sequence type.
  - Replaced stale local/client fallback copy with useful teacher-style guidance and updated the context button to ask a natural "what am I hearing" question from the current screen.

## Session Completion - 2026-06-08

- Milestone: Production Vercel deployment
- Status: Completed
- Clean check: `npm run check; npx vercel@latest --prod --yes deployed dpl_G9HeLg5E4rz26vx1ZLdu1NSMyk5Y; npx vercel inspect reported Ready production target; live Playwright smoke at https://baby-steps-piano.vercel.app/?v=20260608j verified Piano Lab shell, 37 piano keys, coach placeholder, Gospel/Lofi/Bossa world style options, and zero console/request failures`
- Files touched: context/progress_tracker.md
- Technical decisions:
  - Used the existing linked Vercel project `baby-steps-piano` and `npx vercel@latest` because the global `vercel` binary was not installed.
  - Treated the stable public Vercel alias as the verified production URL because deployment-specific/team aliases returned Vercel protection pages.
  - Verified that `babystepspiano.com` is not currently serving the Vercel deployment: DNS points to GoDaddy/DPS IPs and presents a GoDaddy certificate that expired on May 12, 2026.

## Session Completion - 2026-06-21

- Milestone: Cadence selection polish
- Status: Completed
- Clean check: `npm run check; Playwright at http://localhost:3001/?v=cadence-polish-20260621c verified 14 cadence play controls, CSS grid alignment with Ddim-G7-C matching column two, Key: C chip placement, cadence insight text after playing Ddim-G7-C, Cadences coach thread context, zero horizontal overflow, zero transition ghosts, and zero page/console errors; screenshot /tmp/baby-steps-cadence-polish-final.png`
- Files touched: index.html, styles.css, app.js, context/progress_tracker.md
- Technical decisions:
  - Replaced flex wrapping in the cadence catalog with a responsive grid so uneven cadence labels cannot shift later rows out of column alignment.
  - Added a cadence-only insight strip beneath the cadence grid that explains the beginner-friendly musical significance of the currently played cadence.
  - Moved the cadence key label into a compact left-side context chip and switched the AI Coach to a Cadences thread while preserving older non-cadence threads.

## Session Completion - 2026-06-21

- Milestone: Voice-led cadence playback
- Status: Completed for the Cadences catalog.
- Clean check: `npm run check; Playwright at http://localhost:3001/?v=cadence-voice-leading-20260621b verified modal cadences are generated with closest-position MIDI, first C Ionian cadence plays exactly three voiced chords F [65,69,72] -> G [62,67,71] -> C [64,67,72], Ddim-G7-C uses voice-led voicings, and no page/console errors occurred; screenshot /tmp/baby-steps-cadence-voice-leading.png`
- Files touched: app.js, context/progress_tracker.md
- Technical decisions:
  - Routed generated modal cadences through the existing progression voice-leading helper so the labels stay harmonic while playback moves by closer chord shapes.
  - Kept the broader Progression Palette defaults untouched; this change only affects the Cadences catalog requested in the browser comment.
  - Added a dedicated cadence play-button handler so the full-cadence button does not double-trigger the first chord through container click bubbling.

## Session Completion - 2026-06-21

- Milestone: Lower cadence voice-led register
- Status: Completed for the Cadences catalog.
- Clean check: `npm run check; Playwright at http://localhost:3001/?v=cadence-lower-octave-20260621b verified the first C Ionian cadence now starts one octave lower as F [53,57,60] -> G [50,55,59] -> C [52,55,60], Ddim-G7-C also uses the lower voice-led register, the broader I-V-vi-IV voice-led progression start remains C [60,64,67], and no page/console errors occurred; screenshot /tmp/baby-steps-cadence-lower-octave.png`
- Files touched: app.js, context/progress_tracker.md
- Technical decisions:
  - Added a cadence-specific voice-led start octave so cadence playback can sit lower without moving the Progression Palette voice-led register.
  - Extended the shared voice-leading helper with an optional start-octave parameter instead of duplicating the voicing algorithm.

## Session Completion - 2026-06-21

- Milestone: Flash card and chord reference style reset
- Status: Completed for the Chords palette companion surfaces.
- Clean check: `npm run check; Playwright at http://localhost:3001/?v=flash-card-style-reset-20260621d verified zero embedded flash-card mini keyboards, zero embedded dictionary mini keyboards, zero score note-label clutter, 10 dictionary rows still render, the main top keyboard highlights C4/F4/A4 during flash-card playback, no horizontal overflow, and no page/console errors; screenshots /tmp/baby-steps-flash-card-style-reset-front.png and /tmp/baby-steps-reference-style-reset.png`
- Files touched: app.js, styles.css, context/progress_tracker.md
- Technical decisions:
  - Removed duplicate keyboard diagrams from the flash-card and chord-reference surfaces so the persistent top keyboard remains the single visual piano.
  - Reworked the flash card into a compact prompt, step, notation, and answer module instead of a 3D card with embedded piano maps.
  - Reworked the chord dictionary from a faux book spread into an app-native chord reference with formula rows, tone chips, fingering, and notation only.

## Session Completion - 2026-06-21

- Milestone: Demonstration-only AI Piano Coach
- Status: Completed for coach responses and generated artifacts.
- Clean check: `npm run check; git diff --check; API smoke at http://localhost:3001/api/coach verified no practice-drill/kanban/quiz artifacts, no "Try it now" or "Tiny practice" language, Play/Save/Open-only chord-sequence actions, and canonical C major G7 -> C resolution copy; browser smoke at http://localhost:3001/?v=coachdemo-20260621d verified the "Show me an example" quick chip submits, no Try button renders on the demo artifact, no horizontal overflow, and zero console errors`
- Files touched: app.js, index.html, server.js, styles.css, context/progress_tracker.md
- Technical decisions:
  - Reframed the coach system prompt around concept demonstration instead of practice assignment.
  - Blocked practice_drill, kanban_task, and quiz_challenge artifacts server-side and removed those artifact types from the active client registry.
  - Removed the Try button and embedded quiz panel from chord-sequence coach demo cards.
  - Changed the header quick prompt from "What should I try?" to "Show me an example" and made quick prompts submit directly.
  - Added a deterministic C major G7 -> C explanation guard so the coach does not improvise incorrect dominant-resolution voice leading.

## Session Completion - 2026-07-21

- Milestone: Magnet lesson teaching reset
- Status: Completed for the secondary-dominant lesson sequence.
- Clean check: `npm run check`; `git diff --check -- index.html app.js styles.css theory.js context/progress_tracker.md`; served HTML verified `teacherreset` asset keys; Playwright desktop verified fresh Theory starts on `Keyboard Geography`, Progressions starts on `I-IV-V`, and the selected Magnet lesson renders the teacher-led listening sequence with hidden advanced/audio controls and no console errors; Playwright mobile verified the Magnet lesson has no horizontal overflow.
- Files touched: app.js, index.html, styles.css, context/progress_tracker.md
- Technical decisions:
  - Reverted the course entry so Theory does not start on an advanced secondary-dominant color move.
  - Reframed the Magnet Chord screen as a teacher-led listening lesson: problem, plain example, prepared example, comparison, then theory name.
  - Moved custom lesson-pack controls below the lesson list and hid advanced lesson tools on the felt-grammar lesson.
  - Kept slow two-count playback and multi-key transfer examples, but made them support the teaching sequence instead of replacing it.

## Session Completion - 2026-06-21

- Milestone: Flash card follows selected progression
- Status: Completed for Progression Palette selections.
- Clean check: `npm run check`; `git diff --check`; in-app browser smoke at `http://localhost:3001/?v=flash-sync-20260621a` verified selecting `I-vi-IV-V (Pop)` changes the flash-card title to `I-vi-IV-V (Pop) in C major`, changes the prompt to a progression-path question, changes the notation aria label to `C -> Am -> F -> G`, renders one VexFlow SVG with no console errors or horizontal overflow, and the flipped answer side shows `C -> Am -> F -> G` with roman labels `I`, `vi`, `IV`, and `V` instead of the stale `F/C -> C` / `IV/C -> I` plagal card.
- Files touched: app.js, context/progress_tracker.md
- Technical decisions:
  - Added selected Progression Palette card state so the flash card has a real source of truth instead of always reading the static plagal-card object.
  - Added an adapter that converts the selected progression's generated chords into the existing flash-card drill shape, preserving the VexFlow and playback paths.
  - Kept the original plagal card as the fallback only before a progression card is selected.
  - Updated multi-chord flash-card prompts and notation duration so four-chord progressions render as compact quarter-note blocks with progression-specific roman labels.

## Session Completion - 2026-06-21

- Milestone: Flash-card notation labels, barlines, and playback glow
- Status: Completed for long Progression Palette flash cards.
- Clean check: `npm run check`; `git diff --check`; in-app browser smoke at `http://localhost:3001/?v=notation-sync-fix-20260621a` verified the Canon flash card renders chord symbols `C`, `G`, `Am`, `Em`, `F`, `C`, `F`, `G` over the staff, roman labels `I`, `V`, `vi`, `iii`, `IV`, `I`, `IV`, `V`, eight SVG measure-line markings including a final barline, eight SVG-native note glows and zero old HTML glow spans; playback sampling from the answer side verified one active glow at a time reaches all eight chord symbols including the final `G`, with zero console errors and no horizontal overflow.
- Files touched: app.js, styles.css, context/progress_tracker.md
- Technical decisions:
  - Replaced approximate HTML glow spans with SVG-native glow rectangles calculated from the chord's note positions on the treble staff.
  - Added explicit score barlines between chord positions because the compact one-staff VexFlow rendering is used as a flash-card diagram rather than a full multi-measure score.
  - Split score labels into chord symbols over the staff and roman labels beneath them so the answer side carries both chord-name and function information.
  - Kept `Play again` on the answer side during playback so learners can watch the labeled notation while the glow advances.
