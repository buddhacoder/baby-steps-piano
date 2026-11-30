import { readFile, mkdir, writeFile, lstat } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { fileURLToPath } from 'node:url';
import { baseline, CONFIG_HASH, evaluate, MODEL, sha256, summarize, THRESHOLD, validatePng } from './core.mjs';

const { values } = parseArgs({ options: { live: { type: 'boolean', default: false }, limit: { type: 'string', default: '50' } } });
const limit = Number(values.limit);
if (!Number.isInteger(limit) || limit < 1 || limit > 50) throw new Error('--limit must be 1 to 50');
const manifestBytes = await readFile(new URL('./fixtures/manifest.json', import.meta.url));
const manifest = JSON.parse(manifestBytes);
if (manifest.version !== 1 || manifest.cases?.length !== 50 || new Set(manifest.cases.map((item) => item.id)).size !== 50) {
  throw new Error('Generate the 50-fixture dataset first');
}
const cases = manifest.cases.slice(0, limit);
const images = new Map();
for (const item of cases) {
  if (item.provenance !== 'original_synthetic' || !/^case-\d{2}\.png$/.test(item.file) || item.file !== `${item.id}.png`) {
    throw new Error('Only the original synthetic fixture set is authorized');
  }
  const path = new URL(`./fixtures/${item.file}`, import.meta.url);
  if (!(await lstat(path)).isFile()) throw new Error('Fixture must be a regular file');
  const bytes = await readFile(path);
  validatePng(bytes);
  if (sha256(bytes) !== item.sha256) throw new Error('Fixture hash mismatch');
  images.set(item.id, bytes);
}

const startedAt = new Date().toISOString();
const runDirectory = new URL(`./results/${startedAt.replace(/[:.]/g, '-')}-${values.live ? 'live' : 'offline'}/`, import.meta.url);
await mkdir(runDirectory, { recursive: true });
let rows = [];
let status = 'offline_only';
let blocker = null;
if (values.live && !process.env.TYPESAFE_API_KEY?.trim()) {
  status = 'blocked'; blocker = 'TYPESAFE_API_KEY is not configured. No images were uploaded.';
} else if (values.live) {
  rows = await evaluate(cases, {
    key: process.env.TYPESAFE_API_KEY,
    readImage: async (item) => images.get(item.id),
    onRow: async (row) => {
      await writeFile(new URL(`${row.id}.json`, runDirectory), JSON.stringify(row, null, 2) + '\n');
      console.log(`${row.id}: ${row.error || row.action}`);
    },
  });
  status = rows.length === cases.length && rows.every((row) => row.response) ? 'complete_synthetic_smoke_test' : 'partial';
}
const stats = summarize(cases, rows);
const baselineRows = cases.map((item) => ({ id: item.id, action: baseline(item.stats) }));
const baselineRetakes = baselineRows.filter((row) => row.action === 'retake');
const baselineFalseRetakes = baselineRetakes.filter((row) => cases.find((item) => item.id === row.id).expectedAction !== 'retake');
const baselineMissedRetakes = baselineRows.filter((row) => row.action !== 'retake' && cases.find((item) => item.id === row.id).expectedAction === 'retake');
const result = {
  status, blocker, startedAt, modelRequested: MODEL, configHash: CONFIG_HASH, manifestHash: sha256(manifestBytes),
  dataset: 'synthetic_smoke_only', threshold: THRESHOLD,
  metrics: stats, rows,
  baseline: { automaticClassification: 0, retakes: baselineRetakes.length, unnecessaryRetakes: baselineFalseRetakes.length, missedRetakes: baselineMissedRetakes.length, manualSelections: cases.length - baselineRetakes.length, rows: baselineRows },
  manualComparison: { tested: false, accuracy: null, latencyMs: null },
};
await writeFile(new URL('report.json', runDirectory), JSON.stringify(result, null, 2) + '\n');
const show = (value) => value === null ? 'Not measured' : String(value);
const report = `# Jev Image Test\n\nStatus: **${status}**\n\n${blocker || (values.live ? 'Live results are limited to original synthetic images.' : 'Offline validation only. No Jev requests were made.')}\n\n## Test Scope\n\n- Selected ${cases.length} of 50 original synthetic images; no private images.\n- Document-type and readability classification only, not music transcription or finger grading.\n- Model requested: ${MODEL}; exploratory confidence threshold: ${THRESHOLD}. This is not calibrated accuracy.\n- Prompt/config SHA-256: ${CONFIG_HASH}\n- Manifest SHA-256: ${sha256(manifestBytes)}\n- No real-phone-photo or human usability test has been performed.\n\n## Measurements\n\n| Measure | Result |\n| --- | --- |\n| API requests attempted | ${stats.attempted} / ${stats.planned} |\n| Valid model responses | ${stats.valid} |\n| Request/response failures | ${stats.errors} |\n| Correct type classifications | ${stats.classificationCorrect === null ? 'Not measured' : `${stats.classificationCorrect} / ${stats.classificationDenominator}`} |\n| Automatic routes | ${show(stats.automaticRoutes)} |\n| Incorrect automatic routes | ${show(stats.incorrectAutomaticRoutes)} |\n| Manual fallbacks | ${show(stats.manualFallbacks)} |\n| Unnecessary retakes | ${show(stats.unnecessaryRetakes)} |\n| Missed retakes | ${show(stats.missedRetakes)} |\n| Request latency p50 / p95 | ${show(stats.p50Ms)} / ${show(stats.p95Ms)} ms |\n| Returned input / output tokens | ${show(stats.inputTokens)} / ${show(stats.outputTokens)} |\n| Dollar cost | ${rows.length ? 'Unknown; verify provider billing, including failed requests' : 'No API calls made'} |\n\n## Local Comparison\n\nFixed contrast/edge checks flagged ${baselineRetakes.length}/${cases.length} images for retake, including ${baselineFalseRetakes.length} unnecessary retakes. They missed ${baselineMissedRetakes.length} unusable images. The remaining ${cases.length - baselineRetakes.length} require manual document-type selection. These rules do not classify music.\n\nManual selection is a proposed workflow, not a measured human baseline. Its accuracy and completion time are unknown.\n\n## Interpretation\n\n${stats.complete ? 'This run supplies synthetic smoke-test evidence only. Review per-class confusion and every incorrect route before deciding whether to collect a separate real-photo test set.' : 'There is no completed Jev comparison. Do not claim that Jev improves Baby Steps from this report.'}\n\nOnly valid responses enter classification metrics; failures are reported separately. Unreadable fixtures have no document-type truth label and are scored on retake behavior instead. Partial-run denominators must not be treated as the full dataset. Token totals exclude usage unavailable after failed requests.\n\nPer-image results and confusion counts are in [report.json](report.json).\n`;
await writeFile(new URL('REPORT.md', runDirectory), report);
console.log(`Status: ${status}; report: ${fileURLToPath(new URL('REPORT.md', runDirectory))}`);
if (status === 'blocked' || status === 'partial') process.exitCode = 2;
