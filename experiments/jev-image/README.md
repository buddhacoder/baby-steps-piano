# Baby Steps: Jev Image Smoke Test

An isolated test of TypeSafe Jev document-type classification and image readability. It does not change Baby Steps or attempt note transcription, chord inference, fingering assessment, or audio analysis.

## Current Scope

50 original programmatic SVG images, rasterized to 1000x750 PNGs using the existing Playwright installation:

- 15 chord charts, 15 staff-notation samples, 10 piano-keyboard diagrams.
- 5 non-music documents and 5 intentionally unusable images.
- Rotation, contrast, chord symbols, notes, and layouts vary within a small set of templates.

This is a synthetic smoke test, not a representative benchmark. Repeated templates are correlated. Labels are author-defined, not independently adjudicated. There are no real camera photos, handwriting, perspective distortion, mixed-format sheets, or ambiguous borderline cases. Do not claim field accuracy, calibrated confidence, learning benefit, or superiority to manual selection from these results.

The local comparison uses fixed luminance/edge checks followed by manual document-type selection. No human completion times or accuracy have been measured. The original app scanner is not used as a transcription baseline.

## Commands

Run from the Baby Steps project root with the existing dependencies and installed Google Chrome. Set `PLAYWRIGHT_CHANNEL=chromium` to use an already-installed Playwright Chromium instead; the generator installs nothing.

```sh
node experiments/jev-image/generate-fixtures.mjs
node --test experiments/jev-image/test.mjs
node experiments/jev-image/evaluate.mjs
```

The last command is offline-only and never contacts Jev. Inspect `fixtures/contact-sheet.html` or `fixtures/contact-sheet.png` before any upload. Ground-truth labels appear in the local contact sheet and manifest, never in the uploaded request.

For an explicitly authorized live test, make `TYPESAFE_API_KEY` available through a secure local environment, then:

```sh
node experiments/jev-image/evaluate.mjs --live --limit 50
```

Do not paste the key into chat, commit it, or edit the application's `.env`. The runner does not discover credentials. Missing credentials produce a blocked report and zero requests. The separate JevImage service/key is not interchangeable with this TypeSafe endpoint.

Live calls may incur provider charges. This runner caps each invocation at 50 sequential requests, has a 60-second request timeout, disables redirects, and stops on the first HTTP, network, or malformed-response error without retrying. Rerunning a live command makes fresh billable requests: there is deliberately no response cache. Do not run repeatedly without checking the previous result. No purchases or billing changes are part of the test.

## Measurements And Controls

- Fixed model `jev-1.14.0`, prompt/config hash, fixture hashes, and timestamped result folders.
- Predetermined exploratory confidence threshold of 0.85. Confidence is not correctness probability; no threshold tuning on this test set.
- Confusion counts and classification denominators, incorrect automatic routes, manual fallbacks, unnecessary and missed retakes.
- Request latency p50/p95, reported token use, and explicit partial/error counts. Dollar cost remains unknown without billing evidence. Failed requests may still incur charges.
- Unreadable images have no document-type truth label; evaluate their retake handling separately.
- Sanitized typed responses only; no keys, request headers, or raw provider error bodies saved. Test doubles are used only in unit tests, never in evaluation reports.
- Only the generated PNG fixtures are allowed; filenames, expected labels, source code, project context, and user data are not transmitted.

Results are stored in `results/<timestamp>-offline/` or `results/<timestamp>-live/`. The app does not import any experiment code. No server is required to view the contact sheet.

## Decision After A Live Run

First inspect every wrong automatic route and unnecessary retake. A successful synthetic run is only permission to propose a separate, consented, independently labeled real-photo test; it is not a deployment gate. Real-photo evaluation should include a held-out set and a timed manual-selection comparison before deciding whether automatic classification saves effort. Integration, private-image uploads, and any new test budget require separate authorization.

## Official References

Checked 2026-11-01: [System One API](https://docs.typesafe.ai/api/system-one), [image inputs and current experimental status](https://docs.typesafe.ai/images), [Choice response and confidence semantics](https://docs.typesafe.ai/primitives/choice). This uses TypeSafe's image-capable Jev, not the separate JevImage service.
