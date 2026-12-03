require('dotenv').config();
const http = require('http');
const fs = require('fs');
const path = require('path');
const { URL } = require('url');

const PORT = process.env.PORT || 3000;
const ROOT = __dirname;
const OPENAI_API_KEY = process.env.OPENAI_API_KEY;
const OPENAI_MODEL = process.env.OPENAI_MODEL || 'gpt-4.1-mini';
const COACH_PROVIDER = String(process.env.COACH_PROVIDER || 'auto').toLowerCase();
const OLLAMA_URL = process.env.OLLAMA_URL || 'http://127.0.0.1:11434';
const OLLAMA_MODEL = process.env.OLLAMA_MODEL || 'gemma3:4b';
const POLLINATIONS_ENABLED = String(process.env.POLLINATIONS_ENABLED || 'true').toLowerCase() !== 'false';
const POLLINATIONS_URL = process.env.POLLINATIONS_URL || 'https://text.pollinations.ai/openai';
const POLLINATIONS_MODEL = process.env.POLLINATIONS_MODEL || 'openai';
const COACH_STREAM_CHUNK_DELAY_MS = 14;
const COACH_MAX_HISTORY_MESSAGES = 14;
const NOTE_NAMES_SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const NOTE_NAME_TO_PITCH_CLASS = {
  C: 0,
  'C#': 1,
  Db: 1,
  D: 2,
  'D#': 3,
  Eb: 3,
  E: 4,
  F: 5,
  'F#': 6,
  Gb: 6,
  G: 7,
  'G#': 8,
  Ab: 8,
  A: 9,
  'A#': 10,
  Bb: 10,
  B: 11
};

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.mid': 'audio/midi'
};

function sendJson(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(body));
}

function safePath(urlPath) {
  const pathname = decodeURIComponent(urlPath.split('?')[0]);
  const filePath = pathname === '/' ? '/index.html' : pathname;
  const resolved = path.normalize(path.join(ROOT, filePath));
  if (!resolved.startsWith(ROOT)) return null;
  return resolved;
}

async function handleCoach(req, res) {
  try {
    const parsed = await readJsonBody(req);
    const coachTurn = await generateCoachTurn(parsed);
    sendJson(res, 200, {
      answer: coachTurn.assistantText,
      assistantText: coachTurn.assistantText,
      artifact: coachTurn.artifact || null,
      artifacts: coachTurn.artifacts || [],
      threadId: coachTurn.threadId || '',
      mode: coachTurn.mode,
      warning: coachTurn.warning
    });
  } catch (err) {
    sendJson(res, 200, {
      answer: buildOfflineCoachAnswer('Fallback request', {}),
      assistantText: buildOfflineCoachAnswer('Fallback request', {}),
      artifact: null,
      mode: 'offline',
      warning: `Coach error: ${err.message}`
    });
  }
}

async function handleCoachStream(req, res) {
  try {
    const parsed = await readJsonBody(req);
    const coachTurn = await generateCoachTurn(parsed);
    const chunks = chunkTextForStream(coachTurn.assistantText);

    res.writeHead(200, {
      'Content-Type': 'application/x-ndjson; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'Transfer-Encoding': 'chunked'
    });

    res.write(`${JSON.stringify({
      type: 'meta',
      mode: coachTurn.mode,
      warning: coachTurn.warning,
      threadId: coachTurn.threadId || ''
    })}\n`);

    for (const chunk of chunks) {
      res.write(`${JSON.stringify({ type: 'delta', text: chunk })}\n`);
      await wait(COACH_STREAM_CHUNK_DELAY_MS);
    }

    res.write(`${JSON.stringify({
      type: 'done',
      answer: coachTurn.assistantText,
      assistantText: coachTurn.assistantText,
      artifact: coachTurn.artifact || null,
      artifacts: coachTurn.artifacts || [],
      mode: coachTurn.mode,
      warning: coachTurn.warning,
      threadId: coachTurn.threadId || ''
    })}\n`);
    res.end();
  } catch (err) {
    res.writeHead(200, {
      'Content-Type': 'application/x-ndjson; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform'
    });
    res.write(`${JSON.stringify({
      type: 'done',
      answer: buildOfflineCoachAnswer('Fallback request', {}),
      assistantText: buildOfflineCoachAnswer('Fallback request', {}),
      artifact: null,
      mode: 'offline',
      warning: `Coach stream error: ${err.message}`,
      threadId: ''
    })}\n`);
    res.end();
  }
}

async function readJsonBody(req) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    const piece = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += piece.length;
    if (total > 1_000_000) {
      throw new Error('Request body too large.');
    }
    chunks.push(piece);
  }
  const text = Buffer.concat(chunks).toString('utf8').trim();
  if (!text) return {};
  return JSON.parse(text);
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function chunkTextForStream(text) {
  const source = String(text || '').trim();
  if (!source) return [];
  const words = source.split(/\s+/).filter(Boolean);
  const chunks = [];
  let cursor = '';
  words.forEach((word) => {
    const candidate = cursor ? `${cursor} ${word}` : word;
    if (candidate.length > 26) {
      if (cursor) chunks.push(`${cursor} `);
      cursor = word;
    } else {
      cursor = candidate;
    }
  });
  if (cursor) chunks.push(cursor);
  return chunks;
}

async function generateCoachTurn(parsed = {}) {
  const normalized = normalizeCoachRequest(parsed);
  const { question, context, threadId, messages } = normalized;
  if (!question) {
    throw new Error('Question is required.');
  }

  const systemPrompt = buildCoachSystemPrompt();
  const providerMessages = appendContextToConversation(messages, context, question);
  const warnings = [];
  let rawAnswer = '';
  let mode = 'offline';

  const order = resolveCoachProviderOrder();
  for (const provider of order) {
    if (provider === 'ollama') {
      const result = await requestOllamaCoach(systemPrompt, providerMessages);
      if (result?.answer) {
        rawAnswer = result.answer;
        mode = result.mode || 'ollama';
        break;
      }
      if (result?.warning) warnings.push(result.warning);
    }

    if (provider === 'openai') {
      const result = await requestOpenAiCoach(systemPrompt, providerMessages);
      if (result?.answer) {
        rawAnswer = result.answer;
        mode = result.mode || 'openai';
        break;
      }
      if (result?.warning) warnings.push(result.warning);
    }

    if (provider === 'pollinations') {
      const result = await requestPollinationsCoach(systemPrompt, providerMessages);
      if (result?.answer) {
        rawAnswer = result.answer;
        mode = result.mode || 'pollinations';
        break;
      }
      if (result?.warning) warnings.push(result.warning);
    }
  }

  if (!rawAnswer) {
    rawAnswer = buildOfflineCoachAnswer(question, context);
    mode = 'offline';
  }

  const structured = extractStructuredCoachResponse(rawAnswer, {
    question,
    context
  });
  const assistantText = sanitizeCoachAssistantText(structured.assistantText, {
    question,
    context
  });

  return {
    threadId,
    assistantText,
    artifact: structured.artifact || null,
    artifacts: structured.artifacts || [],
    mode,
    warning: warnings.length ? warnings.join(' | ') : undefined
  };
}

function appendContextToConversation(messages, context, question) {
  const base = Array.isArray(messages) ? messages.map((entry) => ({ ...entry })) : [];
  const contextBrief = buildCoachContextBrief(context);
  const contextPayload = JSON.stringify(compactCoachContext(context));
  const contextBlock = [
    contextBrief ? `Current screen:\n${contextBrief}` : '',
    `Context JSON: ${contextPayload}`
  ].filter(Boolean).join('\n');
  if (!base.length) {
    return [{ role: 'user', content: `Question: ${question}\n${contextBlock}` }];
  }
  const last = base[base.length - 1];
  if (last.role === 'user') {
    last.content = `${last.content}\n${contextBlock}`;
    return base;
  }
  base.push({ role: 'user', content: `Question: ${question}\n${contextBlock}` });
  return base;
}

function compactCoachContext(context = {}) {
  const source = context && typeof context === 'object' ? context : {};
  return {
    key: source.key,
    tempo: source.tempo,
    chord: source.chord,
    scale: source.scale,
    arpeggio: source.arpeggio,
    progression: source.progression,
    cadence: source.cadence,
    cadenceEmotion: source.cadenceEmotion,
    surface: source.surface || null,
    selection: source.selection || null,
    currentStudy: source.currentStudy || null,
    progressionPalette: source.progressionPalette || null,
    scaleStudio: source.scaleStudio || null,
    paletteTeaching: source.paletteTeaching || null,
    progressSummary: source.progressSummary || null,
    learningMode: source.learningMode || source?.progress?.labLearningMode || null
  };
}

function buildCoachContextBrief(context = {}) {
  const compact = compactCoachContext(context);
  const lines = [];
  const surface = compact.surface || {};
  const selection = compact.selection || {};
  if (surface.consoleTitle || surface.tableTitle) {
    lines.push(`Screen: ${[surface.consoleTitle, surface.tableTitle].filter(Boolean).join(' / ')}`);
  }
  if (surface.chordMode || surface.paletteTab) {
    lines.push(`Mode: ${[surface.chordMode, surface.paletteTab].filter(Boolean).join(' -> ')}`);
  }
  if (compact.key || compact.tempo) lines.push(`Key/tempo: ${compact.key || 'unknown'} at ${compact.tempo || 'unknown'} BPM`);
  if (selection.chord || compact.chord) lines.push(`Chord focus: ${selection.chord || compact.chord}`);
  if (selection.scale || compact.scale) lines.push(`Scale focus: ${selection.scale || compact.scale}`);
  if (selection.progression || compact.progression) lines.push(`Progression focus: ${selection.progression || compact.progression}`);
  if (compact.progressionPalette?.summary) lines.push(`Progression settings: ${compact.progressionPalette.summary}`);
  if (compact.cadence) lines.push(`Cadence focus: ${compact.cadence}${compact.cadenceEmotion ? ` (${compact.cadenceEmotion})` : ''}`);
  if (compact.currentStudy?.summary) lines.push(`Last thing touched: ${compact.currentStudy.summary}`);
  if (compact.paletteTeaching?.heading) lines.push(`Visible lesson: ${compact.paletteTeaching.heading}`);
  if (compact.paletteTeaching?.shortText) lines.push(`Visible lesson text: ${compact.paletteTeaching.shortText}`);
  if (compact.progressSummary?.summary) lines.push(`Practice history: ${compact.progressSummary.summary}`);
  return lines.join('\n');
}

function normalizeCoachRequest(parsed = {}) {
  const context = parsed?.context && typeof parsed.context === 'object' ? parsed.context : {};
  const directQuestion = String(parsed?.question || '').trim();
  const threadId = String(parsed?.threadId || '').trim();
  const history = sanitizeCoachMessages(parsed?.messages);
  const inferredQuestion = directQuestion || history.filter((entry) => entry.role === 'user').at(-1)?.content || '';
  const question = String(inferredQuestion || '').trim();

  const messages = history.length ? history : (question ? [{ role: 'user', content: question }] : []);
  if (!messages.length && question) {
    messages.push({ role: 'user', content: question });
  }
  const tail = messages[messages.length - 1];
  if (tail?.role !== 'user' || tail?.content !== question) {
    messages.push({ role: 'user', content: question });
  }
  return {
    question,
    context,
    threadId,
    messages: messages.slice(-COACH_MAX_HISTORY_MESSAGES)
  };
}

function sanitizeCoachMessages(input) {
  if (!Array.isArray(input)) return [];
  return input
    .map((entry) => {
      const role = String(entry?.role || '').toLowerCase();
      const content = String(entry?.content || '').trim();
      if (!content) return null;
      if (role !== 'user' && role !== 'assistant') return null;
      return { role, content };
    })
    .filter(Boolean)
    .slice(-COACH_MAX_HISTORY_MESSAGES);
}

function buildCoachSystemPrompt() {
  return [
    'You are the Baby Steps Piano Coach: a sharp, warm adult piano teacher inside the app.',
    'Your job is to make the next musical idea feel obvious to a beginner who may not know the vocabulary yet.',
    'Answer the student in the context of the current screen. If they are on Modes, talk through the mode row. If they are on Progressions, talk through the chord motion. If they are on Scales, talk through the row and tonic.',
    'Start with sound and action before naming. Use note names, chord symbols, numbers, and tiny comparisons the student can immediately hear in the app.',
    'Do not write for the app designer. Do not expose pedagogy-framework words, product philosophy, white-paper language, or meta commentary about how the app teaches.',
    'Do not flatter, diagnose ADHD, or talk down. Keep it adult, calm, concrete, and a little conversational.',
    'Avoid long theory essays, generic 12-minute plans, and abstract definitions unless the student asks for depth.',
    'If the student is confused, name the confusion plainly: what sounds similar, what changed, and what to check with the ear.',
    'A strong answer usually has: Short answer, Hear it, What changed, and a demonstration artifact that plays or shows the idea.',
    'Use lesson links only when they genuinely help; do not stuff links into every answer.',
    '',
    '## RESPONSE FORMAT',
    'Return strict JSON with these top-level keys:',
    '{ "assistantText": string, "artifact": object|null, "artifacts": object[] }',
    '',
    '## ARTIFACT SCHEMAS',
    'Include relevant artifacts to make your response interactive. Each artifact needs a "type" field.',
    '',
    'CHORD_SEQUENCE: { type:"chord_sequence", title:string, key:string, bpm:number, playbackPolicy:{mode:"fixed_sequence"|"circular_row_sweep"}, sequence:[{chord:string, root:string, quality:string, beats:number}], quiz:{prompt:string, conceptId:string} }',
    'LESSON_CARD: { type:"lesson_card", lessonId:string, title:string, tier:number(1-4), description:string }',
    'PLAYABLE_SCORE: { type:"playable_score", title:string, abc:string(ABC notation), key:string, bpm:number }',
    'THEORY_CONCEPT: { type:"theory_concept", title:string, facts:string[], relatedLessons:string[] }',
    '',
    '## DEEP LINKS',
    'In your assistantText, link to lessons using [[Label|route]] wiki syntax.',
    'Example: "Start with [[Major Scales|scales:major]] then try [[Circle of Fifths|foundations:circle-of-fifths]]."',
    'Available lesson route IDs follow the pattern category:lesson-name (e.g. scales:major, chordMastery:scale-notes-to-chords, bluesLanguage:minor-blues-scale, churchHarmony:amen-movement, modulation:dominant-setup).',
    '',
    '## RULES',
    '- assistantText should be 120-220 words unless the student asks for a longer lesson',
    '- Use bullets or short labeled paragraphs, not dense blocks',
    '- Do not use Markdown syntax in assistantText: no **bold**, no markdown links, no horizontal rule separators. Use plain labels and short lines.',
    '- Include one useful artifact when it can demonstrate the answer with sound, notation, or a compact concept card',
    '- For chord/progression/cadence demonstrations, include a chord_sequence artifact',
    '- For notation or melody demonstrations, include a playable_score artifact',
    '- For pure explanation, include a theory_concept artifact instead of assigning a drill',
    '- Do not create practice_drill, kanban_task, or quiz_challenge artifacts. The coach demonstrates concepts; it does not assign practice work.',
    '- Do not use assignment-style headings like "Try it now", "Tiny practice", or "Practice Drill"; use "Hear it" or "Demo" when you want to show a concept.',
    '- Core harmony guard: in C major, G7 resolves to C because B rises to C and F falls to E. Never describe F resolving to F# in C major.',
    '- Never imply the user has to follow a course path; they can practice, explore, or create'
  ].join('\n');
}

function extractStructuredCoachResponse(rawAnswer, { question, context }) {
  const parsed = tryParseJsonFromText(rawAnswer);
  if (parsed && typeof parsed === 'object') {
    const assistantText = String(parsed.assistantText || parsed.answer || '').trim();

    // Support both singular artifact and artifacts array
    let artifacts = [];
    if (Array.isArray(parsed.artifacts) && parsed.artifacts.length) {
      artifacts = parsed.artifacts
        .map(a => normalizeCoachArtifact(a, { question, context }))
        .filter(Boolean);
    }
    const singleArtifact = normalizeCoachArtifact(parsed.artifact, { question, context });
    if (singleArtifact && !artifacts.length) {
      artifacts = [singleArtifact];
    }

    if (assistantText) {
      const fallback = buildFallbackCoachArtifact(question, context);
      return {
        assistantText,
        artifact: artifacts[0] || fallback,
        artifacts: artifacts.length ? artifacts : (fallback ? [fallback] : [])
      };
    }
  }
  const fallback = buildFallbackCoachArtifact(question, context);
  return {
    assistantText: String(rawAnswer || '').trim(),
    artifact: fallback,
    artifacts: fallback ? [fallback] : []
  };
}

function sanitizeCoachAssistantText(text, { question, context } = {}) {
  const withoutPracticeBlocks = String(text || '')
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter((block) => block && !/^(try it now|tiny practice|practice drill)\b/i.test(block))
    .join('\n\n')
    .trim();

  if (shouldUseCanonicalDominantResolutionAnswer(withoutPracticeBlocks, { question, context })) {
    return buildCanonicalDominantResolutionAnswer(context);
  }
  return withoutPracticeBlocks || buildOfflineCoachAnswer(question, context);
}

function shouldUseCanonicalDominantResolutionAnswer(text, { question, context } = {}) {
  const haystack = [
    text,
    question,
    context?.progression?.name,
    Array.isArray(context?.progression?.chords) ? context.progression.chords.join(' ') : '',
    context?.cadence
  ].filter(Boolean).join(' ').toLowerCase();
  const isC = normalizeKeyName(context?.key || 'C') === 'C';
  const mentionsDominant = /(g7|v7|dominant|resolve|resolution|authentic)/i.test(haystack);
  const isCanonicalCResolutionTopic = /\bg7\b/.test(haystack) && /\bc\b/.test(haystack) && /(resolve|resolution|dominant|authentic|v7)/i.test(haystack);
  const hasBadThird = /f\s*(?:-|to|→|becomes|moves)[^.\n]{0,28}f[#♯]/i.test(text)
    || /f[#♯][^.\n]{0,28}(?:third of c|c major)/i.test(text);
  return isC && mentionsDominant && (isCanonicalCResolutionTopic || hasBadThird);
}

function buildCanonicalDominantResolutionAnswer(context = {}) {
  const key = normalizeKeyName(context?.key || 'C');
  return [
    `Short answer: in ${key} major, G7 wants to resolve to C because its two tense guide tones have obvious landing places.`,
    'Hear it: G7 has B and F inside it. B is the leading tone, so it rises one half-step into C. F is the seventh of G7, so it falls one half-step into E. That small contrary motion is the dominant pull.',
    'What changed: the tension notes stop arguing. B becomes the root of the home chord, and F becomes the major third of C. The bass can move G to C underneath, so the whole sound lands instead of hanging.',
    'Demo: play G7 -> C and listen only for B -> C and F -> E. The point is the sound of the resolution, not a drill.'
  ].join('\n\n');
}

function tryParseJsonFromText(raw) {
  const text = String(raw || '').trim();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    // Continue.
  }
  const fenceMatch = text.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  if (fenceMatch) {
    try {
      return JSON.parse(fenceMatch[1]);
    } catch {
      return null;
    }
  }
  const firstBrace = text.indexOf('{');
  const lastBrace = text.lastIndexOf('}');
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    try {
      return JSON.parse(text.slice(firstBrace, lastBrace + 1));
    } catch {
      return null;
    }
  }
  return null;
}

function normalizeCoachArtifact(rawArtifact, { question, context }) {
  if (!rawArtifact || typeof rawArtifact !== 'object') return null;
  const title = String(rawArtifact.title || '').trim();
  const rawType = String(rawArtifact.type || '').trim().toLowerCase();
  const type = rawType || (Array.isArray(rawArtifact.sequence) ? 'chord_sequence' : '');
  const key = normalizeKeyName(rawArtifact.key || context?.key || 'C');
  const bpm = clampNumber(rawArtifact.bpm, Number(context?.tempo) || 80, 30, 240);
  if (!type) return null;
  if (Array.isArray(rawArtifact.sequence) || type === 'chord_sequence' || type === 'progression_drill' || type === 'cadence_drill') {
    return normalizeCoachSequenceArtifact(rawArtifact, { question, context, title, key, bpm, type });
  }
  return normalizeCoachNonSequenceArtifact(rawArtifact, { title, type });
}

function normalizeCoachSequenceArtifact(rawArtifact, { question, context, title, key, bpm, type }) {
  const policyMode = String(rawArtifact?.playbackPolicy?.mode || 'fixed_sequence').trim();
  const sequence = normalizeArtifactSequence(rawArtifact.sequence, key);
  if (!title || !type || !sequence.length) return null;
  const playbackPolicy = {
    mode: policyMode === 'circular_row_sweep' ? 'circular_row_sweep' : 'fixed_sequence',
    circularResolve: policyMode === 'circular_row_sweep',
    finalConfetti: policyMode === 'circular_row_sweep'
  };
  const quizPrompt = String(rawArtifact?.quiz?.prompt || '').trim();
  const conceptId = String(rawArtifact?.quiz?.conceptId || '').trim() || inferConceptIdFromQuestion(question, context);
  return {
    id: String(rawArtifact.id || `coach-${Date.now()}`).trim(),
    title,
    type: 'chord_sequence',
    key,
    bpm,
    playbackPolicy,
    sequence,
    quiz: {
      prompt: quizPrompt || `Recreate ${title} in another key.`,
      conceptId
    },
    actions: ['play', 'save_to_stack', 'open_full_lesson']
  };
}

function normalizeCoachNonSequenceArtifact(rawArtifact, { title, type }) {
  const id = String(rawArtifact.id || `coach-${Date.now()}`).trim();
  if (type === 'theory_concept') {
    if (!title) return null;
    const facts = Array.isArray(rawArtifact.facts)
      ? rawArtifact.facts.map((fact) => String(fact || '').trim()).filter(Boolean).slice(0, 6)
      : [];
    return {
      id,
      type,
      title,
      facts,
      relatedLessons: Array.isArray(rawArtifact.relatedLessons)
        ? rawArtifact.relatedLessons.map((lesson) => String(lesson || '').trim()).filter(Boolean).slice(0, 6)
        : [],
      actions: ['explore', 'related_lessons']
    };
  }
  if (type === 'practice_drill' || type === 'kanban_task' || type === 'quiz_challenge') {
    return null;
  }
  if (type === 'lesson_card') {
    const lessonId = String(rawArtifact.lessonId || '').trim();
    if (!title && !lessonId) return null;
    return {
      id,
      type,
      lessonId,
      title: title || lessonId,
      tier: clampNumber(rawArtifact.tier, 1, 1, 4),
      description: String(rawArtifact.description || rawArtifact.desc || '').trim(),
      actions: ['go_to_lesson', 'add_to_kanban']
    };
  }
  if (type === 'playable_score') {
    const abc = String(rawArtifact.abc || '').trim();
    if (!abc) return null;
    return {
      id,
      type,
      title: title || 'Playable score',
      abc,
      key: String(rawArtifact.key || 'C').trim(),
      bpm: clampNumber(rawArtifact.bpm, 120, 30, 240),
      actions: ['play', 'loop', 'speed']
    };
  }
  return null;
}

function normalizeArtifactSequence(rawSequence, key) {
  if (!Array.isArray(rawSequence)) return [];
  const normalized = [];
  rawSequence.forEach((step) => {
    if (!step || typeof step !== 'object') return;
    const root = normalizeKeyName(step.root || parseRootFromChord(step.chord) || key);
    const quality = normalizeChordQuality(step.quality || parseQualityFromChord(step.chord));
    if (!root || !quality) return;
    const chord = String(step.chord || `${root}${qualityToSuffix(quality)}`).trim();
    const beats = clampNumber(step.beats, 2, 1, 8);
    normalized.push({ chord, root, quality, beats });
  });
  return normalized;
}

function buildFallbackCoachArtifact(question, context) {
  const key = normalizeKeyName(context?.key || 'C');
  const cadence = String(context?.cadence || '').toLowerCase();
  const progression = String(context?.progression || '').toLowerCase();
  const questionText = String(question || '').toLowerCase();
  const bpm = clampNumber(context?.tempo, 80, 30, 240);

  let sequence = [];
  let title = '';
  let type = 'chord_sequence';
  let conceptId = 'core-harmony';

  if (cadence.includes('plagal') || questionText.includes('plagal')) {
    sequence = [
      buildDegreeStep(key, 4, 'major', 2),
      buildDegreeStep(key, 1, 'major', 2)
    ];
    title = `Plagal Cadence in ${key}`;
    conceptId = 'cadence-plagal';
  } else if (cadence.includes('deceptive') || questionText.includes('deceptive')) {
    sequence = [
      buildDegreeStep(key, 5, 'dom7', 2),
      buildDegreeStep(key, 6, 'minor', 2)
    ];
    title = `Deceptive Cadence in ${key}`;
    conceptId = 'cadence-deceptive';
  } else if (cadence.includes('half') || questionText.includes('half cadence')) {
    sequence = [
      buildDegreeStep(key, 2, 'minor', 2),
      buildDegreeStep(key, 5, 'dom7', 2)
    ];
    title = `Half Cadence in ${key}`;
    conceptId = 'cadence-half';
  } else if (cadence.includes('authentic') || questionText.includes('authentic') || questionText.includes('v7')) {
    sequence = [
      buildDegreeStep(key, 5, 'dom7', 2),
      buildDegreeStep(key, 1, 'major', 2)
    ];
    title = `Authentic Cadence in ${key}`;
    conceptId = 'cadence-authentic';
  } else if (progression.includes('ii-v-i') || questionText.includes('ii-v-i')) {
    sequence = [
      buildDegreeStep(key, 2, 'min7', 2),
      buildDegreeStep(key, 5, 'dom7', 2),
      buildDegreeStep(key, 1, 'maj7', 2)
    ];
    title = `ii-V-I Builder in ${key}`;
    conceptId = 'progression-ii-v-i';
  } else {
    sequence = [
      buildDegreeStep(key, 1, 'major', 2),
      buildDegreeStep(key, 4, 'major', 2),
      buildDegreeStep(key, 5, 'dom7', 2),
      buildDegreeStep(key, 1, 'major', 2)
    ];
    title = `Functional Harmony Loop in ${key}`;
    conceptId = 'progression-functional';
  }

  if (!sequence.length) return null;
  return {
    id: `coach-${Date.now()}`,
    title,
    type,
    key,
    bpm,
    playbackPolicy: {
      mode: 'fixed_sequence',
      circularResolve: false,
      finalConfetti: false
    },
    sequence,
    quiz: {
      prompt: `Play this concept in a new key: ${title}.`,
      conceptId
    },
    actions: ['play', 'save_to_stack', 'open_full_lesson']
  };
}

function buildDegreeStep(key, degree, quality, beats) {
  const root = degreeToRoot(key, degree);
  return {
    chord: `${root}${qualityToSuffix(quality)}`,
    root,
    quality,
    beats
  };
}

function degreeToRoot(key, degree) {
  const majorScaleSemitones = [0, 2, 4, 5, 7, 9, 11];
  const tonicPc = noteNameToPitchClass(key);
  const idx = Math.max(1, Math.min(7, Number(degree) || 1)) - 1;
  const pc = (tonicPc + majorScaleSemitones[idx]) % 12;
  return NOTE_NAMES_SHARP[pc];
}

function noteNameToPitchClass(note) {
  const value = NOTE_NAME_TO_PITCH_CLASS[String(note || '').trim()];
  if (Number.isFinite(value)) return value;
  return 0;
}

function normalizeKeyName(value) {
  const text = String(value || '').trim();
  if (!text) return 'C';
  const normalized = text.length > 1 ? `${text[0].toUpperCase()}${text.slice(1)}` : text.toUpperCase();
  if (Number.isFinite(NOTE_NAME_TO_PITCH_CLASS[normalized])) return normalized;
  return 'C';
}

function normalizeChordQuality(value) {
  const raw = String(value || '').trim().toLowerCase();
  if (!raw) return '';
  const alias = {
    '': 'major',
    major: 'major',
    maj: 'major',
    minor: 'minor',
    min: 'minor',
    m: 'minor',
    dim: 'diminished',
    diminished: 'diminished',
    maj7: 'maj7',
    major7: 'maj7',
    min7: 'min7',
    m7: 'min7',
    dom7: 'dom7',
    dominant7: 'dom7',
    '7': 'dom7',
    m7b5: 'm7b5',
    halfdiminished: 'm7b5'
  };
  return alias[raw] || '';
}

function parseRootFromChord(chordSymbol) {
  const text = String(chordSymbol || '').trim();
  const match = text.match(/^([A-G](?:#|b)?)/);
  return match ? normalizeKeyName(match[1]) : '';
}

function parseQualityFromChord(chordSymbol) {
  const text = String(chordSymbol || '').trim();
  if (!text) return '';
  if (/m7b5/i.test(text)) return 'm7b5';
  if (/maj7/i.test(text)) return 'maj7';
  if (/m7/i.test(text)) return 'min7';
  if (/dim/i.test(text)) return 'diminished';
  if (/m(?!aj)/i.test(text)) return 'minor';
  if (/7/.test(text)) return 'dom7';
  return 'major';
}

function qualityToSuffix(quality) {
  const q = normalizeChordQuality(quality);
  if (q === 'major') return '';
  if (q === 'minor') return 'm';
  if (q === 'diminished') return 'dim';
  if (q === 'maj7') return 'maj7';
  if (q === 'min7') return 'm7';
  if (q === 'dom7') return '7';
  if (q === 'm7b5') return 'm7b5';
  return '';
}

function clampNumber(value, fallback, min, max) {
  const num = Number(value);
  const safe = Number.isFinite(num) ? num : fallback;
  return Math.max(min, Math.min(max, safe));
}

function inferConceptIdFromQuestion(question, context) {
  const text = `${question || ''} ${context?.cadence || ''} ${context?.progression || ''}`.toLowerCase();
  if (text.includes('plagal')) return 'cadence-plagal';
  if (text.includes('deceptive')) return 'cadence-deceptive';
  if (text.includes('half')) return 'cadence-half';
  if (text.includes('authentic') || text.includes('v7')) return 'cadence-authentic';
  if (text.includes('ii-v-i')) return 'progression-ii-v-i';
  return 'core-harmony';
}

function resolveCoachProviderOrder() {
  if (COACH_PROVIDER === 'openai') return ['openai', 'ollama', 'pollinations'];
  if (COACH_PROVIDER === 'ollama') return ['ollama', 'openai', 'pollinations'];
  if (COACH_PROVIDER === 'pollinations') return ['pollinations', 'ollama', 'openai'];
  if (COACH_PROVIDER === 'offline') return [];
  return ['ollama', 'openai', 'pollinations'];
}

async function handleCoachStatus(req, res) {
  const ollama = await probeOllamaStatus();
  const pollinations = await probePollinationsStatus();
  sendJson(res, 200, {
    providerPreference: COACH_PROVIDER,
    activeOrder: resolveCoachProviderOrder(),
    openaiConfigured: Boolean(OPENAI_API_KEY),
    openaiModel: OPENAI_MODEL,
    ollama,
    pollinations,
    recommendation: ollama.reachable && ollama.modelInstalled
      ? 'Local Gemma is ready.'
      : Boolean(OPENAI_API_KEY)
        ? 'OpenAI is configured and will be used when local Ollama is unavailable.'
        : pollinations.reachable
          ? 'No local model detected. Cloud fallback is enabled.'
          : 'No online provider is currently available; fallback coach responses only.'
  });
}

async function handleRepertoireMidiProxy(req, res, reqUrl) {
  const target = String(reqUrl.searchParams.get('url') || '').trim();
  if (!target) {
    sendJson(res, 400, { error: 'Missing url query parameter.' });
    return;
  }

  let parsed;
  try {
    parsed = new URL(target);
  } catch {
    sendJson(res, 400, { error: 'Invalid MIDI source URL.' });
    return;
  }

  if (!['http:', 'https:'].includes(parsed.protocol)) {
    sendJson(res, 400, { error: 'Only http/https URLs are supported.' });
    return;
  }

  try {
    const response = await fetchWithTimeout(parsed.toString(), { method: 'GET' }, 15000);
    if (!response.ok) {
      sendJson(res, 502, { error: `Upstream MIDI request failed (${response.status}).` });
      return;
    }
    const arrayBuffer = await response.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    res.writeHead(200, {
      'Content-Type': 'audio/midi',
      'Cache-Control': 'public, max-age=43200'
    });
    res.end(buffer);
  } catch (error) {
    sendJson(res, 502, { error: `Unable to fetch MIDI: ${error.message}` });
  }
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 12000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { ...options, signal: controller.signal });
    return response;
  } finally {
    clearTimeout(timer);
  }
}

async function requestOllamaCoach(systemPrompt, conversationMessages) {
  const ollamaBase = String(OLLAMA_URL || '').trim();
  if (!ollamaBase) {
    return { warning: 'Ollama URL is not configured.' };
  }

  const messages = [
    { role: 'system', content: systemPrompt },
    ...(Array.isArray(conversationMessages) ? conversationMessages : [])
  ];

  try {
    const response = await fetchWithTimeout(`${ollamaBase.replace(/\/$/, '')}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: OLLAMA_MODEL,
        stream: false,
        messages,
        options: {
          temperature: 0.3
        }
      })
    }, 12000);

    const payload = await response.json();
    if (!response.ok) {
      return { warning: payload?.error || `Ollama request failed (${response.status}).` };
    }

    const answer = String(payload?.message?.content || payload?.response || '').trim();
    if (!answer) {
      const transcript = messages
        .map((entry) => `${entry.role.toUpperCase()}: ${entry.content}`)
        .join('\n');
      const generateFallback = await fetchWithTimeout(`${ollamaBase.replace(/\/$/, '')}/api/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: OLLAMA_MODEL,
          stream: false,
          prompt: transcript,
          options: { temperature: 0.3 }
        })
      }, 12000);
      const fallbackPayload = await generateFallback.json();
      const fallbackAnswer = String(fallbackPayload?.response || '').trim();
      if (!fallbackAnswer) {
        return { warning: 'Ollama returned an empty response.' };
      }
      return { answer: fallbackAnswer, mode: 'ollama' };
    }
    return { answer, mode: 'ollama' };
  } catch (error) {
    return { warning: `Ollama unavailable: ${error.message}` };
  }
}

async function requestOpenAiCoach(systemPrompt, conversationMessages) {
  if (!OPENAI_API_KEY) {
    return { warning: 'OpenAI API key is not configured.' };
  }

  try {
    const apiRes = await fetchWithTimeout('https://api.openai.com/v1/responses', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${OPENAI_API_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model: OPENAI_MODEL,
        input: [
          { role: 'system', content: systemPrompt },
          ...(Array.isArray(conversationMessages) ? conversationMessages : [])
        ],
        max_output_tokens: 500
      })
    }, 14000);

    const apiJson = await apiRes.json();
    if (!apiRes.ok) {
      return { warning: apiJson?.error?.message || `OpenAI request failed (${apiRes.status}).` };
    }

    const answer = extractResponseText(apiJson);
    if (!answer) {
      return { warning: 'OpenAI returned an empty response.' };
    }
    return { answer, mode: 'openai' };
  } catch (error) {
    return { warning: `OpenAI unavailable: ${error.message}` };
  }
}

async function requestPollinationsCoach(systemPrompt, conversationMessages) {
  if (!POLLINATIONS_ENABLED) {
    return { warning: 'Pollinations fallback is disabled.' };
  }

  try {
    const response = await fetchWithTimeout(POLLINATIONS_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'User-Agent': 'curl/8.4.0'
      },
      body: JSON.stringify({
        model: POLLINATIONS_MODEL,
        messages: [
          { role: 'system', content: systemPrompt },
          ...(Array.isArray(conversationMessages) ? conversationMessages : [])
        ],
        temperature: 0.3
      })
    }, 14000);

    const raw = await response.text();
    let payload;
    try {
      payload = JSON.parse(raw);
    } catch {
      return { warning: `Pollinations returned non-JSON response (${response.status}).` };
    }
    if (!response.ok) {
      return { warning: payload?.error?.message || `Pollinations request failed (${response.status}).` };
    }

    const answer = extractChatCompletionText(payload);
    if (!answer) {
      return { warning: 'Pollinations returned an empty response.' };
    }
    return { answer, mode: 'pollinations' };
  } catch (error) {
    return { warning: `Pollinations unavailable: ${error.message}` };
  }
}

function buildOfflineCoachAnswer(question, context) {
  const key = String(context?.key || 'C');
  const progression = String(context?.progression || 'I-vi-IV-V (Pop)');
  const cadence = String(context?.cadence || 'Authentic (V-I)');
  const cadenceEmotion = String(context?.cadenceEmotion || 'resolved and grounded');
  const chord = String(context?.chord || `${key}`);
  const tempo = Number(context?.tempo) || 90;
  const intent = detectCoachIntent(question);
  const surfaceTitle = String(context?.surface?.consoleTitle || '').trim();
  const tableTitle = String(context?.surface?.tableTitle || '').trim();
  const visibleLesson = String(context?.paletteTeaching?.heading || '').trim();
  let theory = buildLocalTheoryExplanation(intent, {
    key,
    progression,
    cadence,
    cadenceEmotion,
    chord
  });
  if (String(context?.surface?.paletteTab || '').toLowerCase() === 'modes') {
    const visibleHint = String(context?.paletteTeaching?.focus || context?.paletteTeaching?.shortText || '').trim();
    theory = visibleHint
      ? `Keep ${key} feeling like home, then listen for the one changed note. ${visibleHint}`
      : `A mode keeps ${key} feeling like home but swaps one color note, so it can feel related to major or minor without sounding exactly the same.`;
  }
  const appDrill = buildLocalAppDrill(intent, {
    key,
    progression,
    cadence,
    chord
  });
  const transfer = buildLocalTransferPrompt(intent, {
    key,
    progression,
    cadence
  });
  const screenLine = [surfaceTitle, tableTitle, visibleLesson].filter(Boolean).join(' / ');

  return [
    `Short answer: ${theory}`,
    screenLine ? `Right now you are looking at: ${screenLine}.` : '',
    `What to listen for: do not try to hear every label at once. Listen for the one thing that changes the feeling, then check whether home still feels like ${key}.`,
    `Demo in the app: ${appDrill}`,
    `What changed: compare the sound before and after the motion; the coach should show the move, not assign a drill.`,
    `Piano transfer: ${transfer}`
  ].filter(Boolean).join('\n\n');
}

function detectCoachIntent(question) {
  const q = String(question || '').toLowerCase();
  if (/(voicing|voice[- ]?leading|voice[- ]?lead|inversion|guide tone)/.test(q)) {
    return { key: 'voicing', label: 'Voicing + Voice-Leading' };
  }
  if (/(scale|mode|pentatonic|color|diminished|whole tone)/.test(q)) {
    return { key: 'scale', label: 'Scale + Color' };
  }
  if (/(cadence|resolve|resolution|authentic|plagal|deceptive|half)/.test(q)) {
    return { key: 'cadence', label: 'Cadence Mechanics' };
  }
  if (/(ear|hear|recognize|listen)/.test(q)) {
    return { key: 'ear', label: 'Ear Training' };
  }
  return { key: 'general', label: 'Core Harmony' };
}

function buildLocalTheoryExplanation(intent, data) {
  if (intent.key === 'voicing') {
    return `In ${data.key}, treat ${data.chord} as the anchor and connect voices with the smallest motion between chords in ${data.progression}.`;
  }
  if (intent.key === 'scale') {
    return `Use ${data.key} chord tones as landing notes; scales are color between stable tones, and the ${data.cadence} cadence confirms home.`;
  }
  if (intent.key === 'cadence') {
    return `${data.cadence} works because tension tones lean into stable chord tones, so the listener hears release instead of random motion.`;
  }
  if (intent.key === 'ear') {
    return `Hearing improves when you predict the next harmony before playing; ${data.progression} gives a repeatable tension-release map in ${data.key}.`;
  }
  return `In ${data.key}, ${data.progression} creates direction; ${data.cadence} closes the phrase with a ${data.cadenceEmotion} finish.`;
}

function buildLocalAppDrill(intent, data) {
  if (intent.key === 'voicing') {
    return `Open Chords tab, hold each chord in ${data.progression}, and compare only the notes that changed before releasing.`;
  }
  if (intent.key === 'scale') {
    return `Play a scale row in Scales, then immediately play a matching chord row so you hear scale-to-chord targeting in one key.`;
  }
  if (intent.key === 'cadence') {
    return `Open Cadences and trigger ${data.cadence}, then transpose to 2 nearby keys and compare emotional pull.`;
  }
  if (intent.key === 'ear') {
    return `Play a progression sweep, pause before the last chord, sing the target note, then check accuracy by playing it.`;
  }
  return `Use ${data.chord} as your start voicing, then run ${data.progression} at tempo and keep timing locked.`;
}

function buildLocalTransferPrompt(intent, data) {
  if (intent.key === 'voicing') {
    return `On piano, keep top voice nearly static while moving through ${data.progression} in ${data.key}.`;
  }
  if (intent.key === 'scale') {
    return `On piano, improvise one short phrase per chord, landing on a chord tone at each change.`;
  }
  if (intent.key === 'cadence') {
    return `Play the cadence in ${data.key}, then immediately repeat in two new keys without stopping.`;
  }
  if (intent.key === 'ear') {
    return `Before each chord, say out loud whether you expect tension or release, then verify by playing.`;
  }
  return `Play ${data.progression} in ${data.key} on real piano with no pedal first, then add pedal only after timing is clean.`;
}

function extractResponseText(payload) {
  if (typeof payload.output_text === 'string' && payload.output_text.trim()) {
    return payload.output_text.trim();
  }

  const output = Array.isArray(payload.output) ? payload.output : [];
  for (const item of output) {
    const content = Array.isArray(item.content) ? item.content : [];
    for (const part of content) {
      if (typeof part.text === 'string' && part.text.trim()) return part.text.trim();
    }
  }
  return '';
}

function extractChatCompletionText(payload) {
  const content = payload?.choices?.[0]?.message?.content;
  if (typeof content === 'string' && content.trim()) {
    return content.trim();
  }
  if (Array.isArray(content)) {
    const text = content
      .map((part) => (typeof part?.text === 'string' ? part.text : ''))
      .join('')
      .trim();
    if (text) return text;
  }
  return '';
}

async function probeOllamaStatus() {
  const ollamaBase = String(OLLAMA_URL || '').trim();
  if (!ollamaBase) {
    return {
      configured: false,
      reachable: false,
      model: OLLAMA_MODEL,
      modelInstalled: false,
      warning: 'Ollama URL is not configured.'
    };
  }

  try {
    const response = await fetchWithTimeout(`${ollamaBase.replace(/\/$/, '')}/api/tags`, { method: 'GET' }, 2000);
    if (!response.ok) {
      return {
        configured: true,
        reachable: false,
        model: OLLAMA_MODEL,
        modelInstalled: false,
        warning: `Ollama tags failed (${response.status}).`
      };
    }

    const payload = await response.json();
    const models = Array.isArray(payload?.models) ? payload.models : [];
    const installedNames = models.map((model) => String(model?.name || '').trim());
    const modelInstalled = installedNames.includes(OLLAMA_MODEL);
    return {
      configured: true,
      reachable: true,
      model: OLLAMA_MODEL,
      modelInstalled
    };
  } catch (error) {
    return {
      configured: true,
      reachable: false,
      model: OLLAMA_MODEL,
      modelInstalled: false,
      warning: `Ollama unreachable: ${error.message}`
    };
  }
}

async function probePollinationsStatus() {
  if (!POLLINATIONS_ENABLED) {
    return {
      enabled: false,
      reachable: false,
      url: POLLINATIONS_URL,
      model: POLLINATIONS_MODEL,
      warning: 'Pollinations is disabled by config.'
    };
  }

  try {
    const response = await fetchWithTimeout(POLLINATIONS_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'User-Agent': 'curl/8.4.0'
      },
      body: JSON.stringify({
        model: POLLINATIONS_MODEL,
        messages: [{ role: 'user', content: 'ping' }],
        max_tokens: 8
      })
    }, 3000);

    const raw = await response.text();
    let parsed = null;
    try {
      parsed = JSON.parse(raw);
    } catch {
      parsed = null;
    }

    const reachable = response.ok && Boolean(extractChatCompletionText(parsed || {}));
    return {
      enabled: true,
      reachable,
      url: POLLINATIONS_URL,
      model: POLLINATIONS_MODEL,
      warning: reachable ? undefined : `Pollinations probe failed (${response.status}).`
    };
  } catch (error) {
    return {
      enabled: true,
      reachable: false,
      url: POLLINATIONS_URL,
      model: POLLINATIONS_MODEL,
      warning: `Pollinations unreachable: ${error.message}`
    };
  }
}

const productRules = require('./theory-cards-product');
const WAITLIST_PATH = path.join(ROOT, 'data', 'waitlist.json');

function stripeConfig() {
  return productRules.checkoutConfigured(
    process.env.STRIPE_SECRET_KEY,
    process.env.STRIPE_PRICE_MONTHLY,
    process.env.STRIPE_PRICE_YEARLY
  );
}

function publicOrigin(req) {
  const forwarded = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
  const proto = forwarded || 'http';
  const host = req.headers.host || `localhost:${PORT}`;
  return `${proto}://${host}`;
}

function loadSongDecodes() {
  const file = path.join(ROOT, 'data', 'song-decodes.json');
  const payload = JSON.parse(fs.readFileSync(file, 'utf8'));
  return Array.isArray(payload.songs) ? payload.songs : [];
}

function clipText(value, max) {
  return String(value || '').replace(/\s+/g, ' ').trim().slice(0, max);
}

function pastedSong(body) {
  const pattern = clipText(body && body.pattern, 180);
  if (!pattern) return null;
  return {
    title: clipText(body.title, 80) || 'Your chords',
    pattern,
    key: clipText(body.key, 40),
    summary: clipText(body.summary, 400)
  };
}

function lifetimeReady() {
  return productRules.checkoutConfigured(
    process.env.STRIPE_SECRET_KEY,
    process.env.STRIPE_PRICE_LIFETIME,
    process.env.STRIPE_PRICE_LIFETIME
  ).ok;
}

async function stripeRequest(method, stripePath, params) {
  const key = String(process.env.STRIPE_SECRET_KEY || '').trim();
  const response = await fetchWithTimeout(`https://api.stripe.com/v1/${stripePath}`, {
    method,
    headers: {
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/x-www-form-urlencoded'
    },
    body: params ? new URLSearchParams(params).toString() : undefined
  }, 8000);
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = payload && payload.error && payload.error.message ? payload.error.message : 'Stripe request failed';
    throw new Error(message);
  }
  return payload;
}

async function handleSongDecode(req, res) {
  try {
    const body = await readJsonBody(req);
    const songId = String(body.songId || '').slice(0, 80);
    const song = loadSongDecodes().find((item) => item && item.id === songId) || pastedSong(body);
    if (!song) {
      sendJson(res, 404, { text: null, source: 'none' });
      return;
    }
    const fallback = { text: song.summary || '', source: 'cards' };
    const key = String(process.env.OPENAI_API_KEY || '').trim();
    if (!key || key.includes('your_api_key')) {
      sendJson(res, 200, fallback);
      return;
    }
    const prompt = [
      'Write two sentences for an adult returning to piano.',
      'Explain why this chord pattern feels the way it does.',
      'Do not quote lyrics. Do not invent a melody. Do not name songs you were not given.',
      `Title: ${song.title}`,
      `Pattern: ${song.pattern}`,
      `Key: ${song.key}`,
      `Notes: ${song.summary || ''}`
    ].join('\n');
    const apiRes = await fetchWithTimeout('https://api.openai.com/v1/responses', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${key}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model: OPENAI_MODEL,
        input: prompt,
        max_output_tokens: 160
      })
    }, 6000);
    const payload = await apiRes.json().catch(() => ({}));
    const text = extractChatCompletionText(payload) || payload.output_text || '';
    sendJson(res, 200, text && String(text).trim() ? { text: String(text).trim(), source: 'openai' } : fallback);
  } catch {
    sendJson(res, 200, { text: null, source: 'cards' });
  }
}

function readWaitlist() {
  try {
    const parsed = JSON.parse(fs.readFileSync(WAITLIST_PATH, 'utf8'));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function handleWaitlist(req, res) {
  try {
    const body = await readJsonBody(req);
    const email = productRules.normalizeEmail(body.email);
    if (!email) {
      sendJson(res, 400, { ok: false, error: 'Enter a real email address.' });
      return;
    }
    const source = String(body.source || 'landing').slice(0, 40);
    const list = readWaitlist();
    if (!list.some((entry) => entry && entry.email === email)) {
      list.push({ email, source, at: new Date().toISOString() });
      fs.mkdirSync(path.dirname(WAITLIST_PATH), { recursive: true });
      fs.writeFileSync(WAITLIST_PATH, JSON.stringify(list, null, 2));
    }
    sendJson(res, 200, { ok: true });
  } catch {
    sendJson(res, 400, { ok: false, error: 'The list could not be saved.' });
  }
}

function handleBillingStatus(req, res) {
  const checkout = stripeConfig();
  sendJson(res, 200, {
    checkout: checkout.ok,
    reason: checkout.reason,
    devPro: ['1', 'true', 'yes'].includes(String(process.env.THEORY_CARDS_DEV_PRO || '').trim().toLowerCase()),
    monthly: productRules.PRICE_MONTHLY,
    yearly: productRules.PRICE_YEARLY,
    lifetime: lifetimeReady(),
    lifetimePrice: productRules.PRICE_LIFETIME,
    foundingCap: productRules.FOUNDING_CAP
  });
}

async function handleBillingCheckout(req, res) {
  const checkout = stripeConfig();
  try {
    const body = await readJsonBody(req);
    const choice = productRules.checkoutPlan(body.plan);
    if (choice.field === 'lifetime') {
      if (!lifetimeReady()) {
        sendJson(res, 503, { error: 'Lifetime checkout is not configured.', reason: 'missing' });
        return;
      }
    } else if (!checkout.ok) {
      sendJson(res, 503, { error: 'Checkout is not configured.', reason: checkout.reason });
      return;
    }
    const price = choice.field === 'lifetime'
      ? process.env.STRIPE_PRICE_LIFETIME
      : choice.field === 'yearly'
        ? process.env.STRIPE_PRICE_YEARLY
        : process.env.STRIPE_PRICE_MONTHLY;
    const origin = publicOrigin(req);
    const session = await stripeRequest('POST', 'checkout/sessions', {
      mode: choice.mode,
      'line_items[0][price]': price,
      'line_items[0][quantity]': '1',
      success_url: `${origin}/index.html?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/index.html?checkout=cancel&mode=cards`,
      'metadata[plan]': choice.field
    });
    sendJson(res, 200, { url: session.url || '' });
  } catch (error) {
    sendJson(res, 502, { error: 'Checkout could not start.' });
  }
}

async function handleBillingConfirm(req, res, reqUrl) {
  const checkout = stripeConfig();
  const sessionId = String(reqUrl.searchParams.get('session_id') || '');
  if ((!checkout.ok && !lifetimeReady()) || !sessionId.startsWith('cs_test_')) {
    sendJson(res, 200, { pro: false });
    return;
  }
  try {
    const session = await stripeRequest('GET', `checkout/sessions/${encodeURIComponent(sessionId)}`);
    const paid = session && session.livemode === false && (session.payment_status === 'paid' || session.status === 'complete');
    sendJson(res, 200, { pro: Boolean(paid), plan: session && session.metadata ? session.metadata.plan : '' });
  } catch {
    sendJson(res, 200, { pro: false });
  }
}

const server = http.createServer((req, res) => {
  const reqUrl = new URL(req.url, `http://${req.headers.host}`);

  if (req.method === 'POST' && reqUrl.pathname === '/api/coach') {
    void handleCoach(req, res);
    return;
  }

  if (req.method === 'POST' && reqUrl.pathname === '/api/coach/stream') {
    void handleCoachStream(req, res);
    return;
  }

  if (req.method === 'GET' && reqUrl.pathname === '/api/coach/status') {
    handleCoachStatus(req, res);
    return;
  }

  if (req.method === 'GET' && reqUrl.pathname === '/api/repertoire/midi') {
    handleRepertoireMidiProxy(req, res, reqUrl);
    return;
  }

  if (req.method === 'GET' && reqUrl.pathname === '/api/config') {
    sendJson(res, 200, {
      supabaseUrl: process.env.SUPABASE_URL || '',
      supabaseAnonKey: process.env.SUPABASE_ANON_KEY || ''
    });
    return;
  }

  if (req.method === 'GET' && reqUrl.pathname === '/api/billing/status') {
    handleBillingStatus(req, res);
    return;
  }

  if (req.method === 'POST' && reqUrl.pathname === '/api/billing/checkout') {
    void handleBillingCheckout(req, res);
    return;
  }

  if (req.method === 'GET' && reqUrl.pathname === '/api/billing/confirm') {
    void handleBillingConfirm(req, res, reqUrl);
    return;
  }

  if (req.method === 'POST' && reqUrl.pathname === '/api/song-decode') {
    void handleSongDecode(req, res);
    return;
  }

  if (req.method === 'POST' && reqUrl.pathname === '/api/waitlist') {
    void handleWaitlist(req, res);
    return;
  }

  if (req.method !== 'GET') {
    sendJson(res, 405, { error: 'Method not allowed' });
    return;
  }

  const requestPath = reqUrl.pathname === '/welcome' ? '/landing.html' : reqUrl.pathname;
  const filePath = safePath(requestPath);
  if (!filePath) {
    sendJson(res, 400, { error: 'Invalid path' });
    return;
  }

  fs.readFile(filePath, (err, content) => {
    if (err) {
      if (err.code === 'ENOENT') {
        sendJson(res, 404, { error: 'Not found' });
        return;
      }
      sendJson(res, 500, { error: 'Failed to read file' });
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    const type = MIME_TYPES[ext] || 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': type });
    res.end(content);
  });
});

if (require.main === module) {
  server.listen(PORT, () => {
    console.log(`Baby Steps server running on http://localhost:${PORT}`);
  });
} else {
  module.exports = (req, res) => {
    server.emit('request', req, res);
  };
}
