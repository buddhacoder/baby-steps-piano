# Jev Image Test

Status: **blocked**

TYPESAFE_API_KEY is not configured. No images were uploaded.

## Test Scope

- Selected 50 of 50 original synthetic images; no private images.
- Document-type and readability classification only, not music transcription or finger grading.
- Model requested: jev-1.14.0; exploratory confidence threshold: 0.85. This is not calibrated accuracy.
- Prompt/config SHA-256: deed5c139d0a9b35cf49cff1cc8cc76941704340aff5e2045945c0a7473d5611
- Manifest SHA-256: fd852518218fa8d6f50fc6523760fbb40309c288e30b3adc3ce935f5a0114759
- No real-phone-photo or human usability test has been performed.

## Measurements

| Measure | Result |
| --- | --- |
| API requests attempted | 0 / 50 |
| Valid model responses | 0 |
| Request/response failures | 0 |
| Correct type classifications | Not measured |
| Automatic routes | Not measured |
| Incorrect automatic routes | Not measured |
| Manual fallbacks | Not measured |
| Unnecessary retakes | Not measured |
| Missed retakes | Not measured |
| Request latency p50 / p95 | Not measured / Not measured ms |
| Returned input / output tokens | Not measured / Not measured |
| Dollar cost | No API calls made |

## Local Comparison

Fixed contrast/edge checks flagged 5/50 images for retake, including 0 unnecessary retakes. They missed 0 unusable images. The remaining 45 require manual document-type selection. These rules do not classify music.

Manual selection is a proposed workflow, not a measured human baseline. Its accuracy and completion time are unknown.

## Interpretation

There is no completed Jev comparison. Do not claim that Jev improves Baby Steps from this report.

Only valid responses enter classification metrics; failures are reported separately. Unreadable fixtures have no document-type truth label and are scored on retake behavior instead. Partial-run denominators must not be treated as the full dataset. Token totals exclude usage unavailable after failed requests.

Per-image results and confusion counts are in [report.json](report.json).
