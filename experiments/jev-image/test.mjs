import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { baseline, buildRequest, evaluate, QUESTIONS, route, sha256, summarize, validatePng, validateResponse } from './core.mjs';

const manifest = JSON.parse(await readFile(new URL('./fixtures/manifest.json', import.meta.url)));
const png = await readFile(new URL('./fixtures/case-01.png', import.meta.url));
function response(type = 'chord_chart', quality = 'readable') {
  const answer = (name, choice) => ({ type: 'choice', choice, confidence: 1, probabilities: Object.fromEntries(Object.keys(QUESTIONS[name].criteria).map((key) => [key, key === choice ? 1 : 0])) });
  return { model: 'unit-test-stub', answers: { document_type: answer('document_type', type), readability: answer('readability', quality) }, usage: { input_tokens: 10, output_tokens: 5 } };
}

test('50 original PNG fixtures have unique hashes, correct dimensions, and balanced labels', async () => {
  assert.equal(manifest.cases.length, 50);
  assert.equal(new Set(manifest.cases.map((item) => item.sha256)).size, 50);
  const counts = {};
  for (const item of manifest.cases) {
    assert.match(item.file, /^case-\d{2}\.png$/);
    const bytes = await readFile(new URL(`./fixtures/${item.file}`, import.meta.url));
    assert.equal(sha256(bytes), item.sha256);
    assert.deepEqual(validatePng(bytes), { width: 1000, height: 750 });
    assert.equal(item.provenance, 'original_synthetic');
    counts[item.expectedType] = (counts[item.expectedType] || 0) + 1;
  }
  assert.deepEqual(counts, { chord_chart: 15, staff_notation: 15, keyboard_diagram: 10, other: 5, null: 5 });
});

test('request contains only image bytes and static questions, with no fixture label or filename', () => {
  const request = buildRequest(png);
  const id = request.state.image;
  assert.match(id, /^[a-f0-9-]{36}$/);
  assert.deepEqual(Object.keys(request.state), ['image']);
  assert.deepEqual(Object.keys(request.assets), [id]);
  assert.equal(request.assets[id].data_base64, png.toString('base64'));
  assert.equal(JSON.stringify(request).includes('case-01'), false);
  assert.equal(JSON.stringify(request).includes('expectedType'), false);
});

test('invalid images and unsupported dimensions are rejected', () => {
  assert.throws(() => validatePng(Buffer.from('not an image')));
  const small = Buffer.from(png); small.writeUInt32BE(279, 16);
  assert.throws(() => validatePng(small));
  const large = Buffer.from(png); large.writeUInt32BE(1569, 20);
  assert.throws(() => validatePng(large));
});

test('routing abstains on uncertainty and distinguishes retake from unsupported', () => {
  assert.equal(route(validateResponse(response()).answers), 'chord_chart');
  assert.equal(route(response('other').answers), 'unsupported');
  assert.equal(route(response('uncertain').answers), 'manual');
  assert.equal(route(response('chord_chart', 'unreadable').answers), 'retake');
  const low = response(); low.answers.document_type.confidence = 0.84;
  assert.equal(route(low.answers), 'manual');
  low.answers.readability.choice = 'unreadable'; low.answers.readability.confidence = 0.4;
  assert.equal(route(low.answers), 'manual');
});

test('malformed model output is not accepted as a prediction', () => {
  for (const mutate of [
    (v) => { v.answers.document_type.choice = 'invented'; },
    (v) => { v.answers.document_type.confidence = NaN; },
    (v) => { v.answers.document_type.probabilities.other = 0.8; },
    (v) => { delete v.usage; },
  ]) {
    const value = response(); mutate(value); assert.throws(() => validateResponse(value));
  }
});

test('missing credentials cause zero transport calls', async () => {
  let calls = 0;
  await assert.rejects(evaluate(manifest.cases, { key: '', readImage: async () => png, send: async () => { calls++; } }), /not configured/);
  assert.equal(calls, 0);
});

test('HTTP failures stop the run without retries or saved provider bodies', async () => {
  let calls = 0;
  const rows = await evaluate(manifest.cases.slice(0, 2), {
    key: 'unit-test-only', readImage: async () => png,
    send: async (url, options) => {
      calls++; assert.equal(options.redirect, 'error');
      assert.equal(url, 'https://api.typesafe.ai/v1/systemone');
      return { ok: false, status: 401 };
    },
  });
  assert.equal(calls, 1); assert.equal(rows[0].error, 'HTTP 401');
  assert.equal(summarize(manifest.cases, rows).complete, false);
});

test('test double exercises the transport path, not Jev accuracy', async () => {
  const rows = await evaluate(manifest.cases.slice(0, 1), {
    key: 'unit-test-only', readImage: async () => png,
    send: async () => ({ ok: true, json: async () => response() }),
  });
  assert.equal(rows[0].response.model, 'unit-test-stub');
  assert.equal(rows[0].action, 'chord_chart');
});

test('no model calls means null performance metrics, never zero errors presented as accuracy', () => {
  const stats = summarize(manifest.cases, []);
  assert.equal(stats.classificationCorrect, null); assert.equal(stats.incorrectAutomaticRoutes, null);
  assert.equal(stats.p50Ms, null); assert.equal(stats.complete, false);
});

test('baseline flags blank inputs and leaves content selection to a human', () => {
  assert.equal(baseline({ luminanceStdDev: 0, meanEdgeDifference: 0 }), 'retake');
  assert.equal(baseline({ luminanceStdDev: 40, meanEdgeDifference: 2 }), 'manual');
});

test('request cap and fixture tampering both stop before transport', async () => {
  let calls = 0;
  const options = { key: 'unit-test-only', readImage: async () => png, send: async () => { calls++; } };
  await assert.rejects(evaluate([...manifest.cases, manifest.cases[0]], options), /1 to 50/);
  await assert.rejects(evaluate([{ ...manifest.cases[0], sha256: 'wrong' }], options), /hash mismatch/);
  assert.equal(calls, 0);
});

test('malformed responses fall back and stop without persisting raw data', async () => {
  const rows = await evaluate(manifest.cases.slice(0, 1), {
    key: 'unit-test-only', readImage: async () => png,
    send: async () => ({ ok: true, json: async () => ({ secretLikeProviderField: 'do-not-save' }) }),
  });
  assert.equal(rows[0].error, 'Invalid API response');
  assert.equal(rows[0].action, 'manual');
  assert.equal(JSON.stringify(rows).includes('do-not-save'), false);
});

test('partial metrics separate wrong routes, needless retakes, and failures', () => {
  const cases = [
    { id: 'a', expectedType: 'chord_chart', expectedAction: 'chord_chart' },
    { id: 'b', expectedType: 'staff_notation', expectedAction: 'staff_notation' },
    { id: 'c', expectedType: null, expectedAction: 'retake' },
  ];
  const stats = summarize(cases, [
    { id: 'a', action: 'keyboard_diagram', response: response('keyboard_diagram'), latencyMs: 10 },
    { id: 'b', action: 'retake', response: response('staff_notation', 'unreadable'), latencyMs: 20 },
    { id: 'c', action: 'manual', error: 'HTTP 500', latencyMs: 30 },
  ]);
  assert.equal(stats.classificationCorrect, 1);
  assert.equal(stats.classificationDenominator, 2);
  assert.equal(stats.incorrectAutomaticRoutes, 1);
  assert.equal(stats.unnecessaryRetakes, 1);
  assert.equal(stats.errors, 1);
  assert.equal(stats.complete, false);
  assert.equal(stats.p50Ms, 20);
  assert.equal(stats.p95Ms, 30);
});
