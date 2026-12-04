/* Theory Cards scheduling + spaced repetition.
   Pure data helpers. No DOM, no audio, no timers.
   Audio timelines are absolute offsets so the UI can place every note
   on the audio clock in one pass. */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }
  root.TheoryCardsModel = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const STORAGE_KEY = "baby-steps-theory-cards-v1";
  const SESSION_SIZE = 8;
  const MORE_SIZE = 5;
  const REQUEUE_LIMIT = 2;
  const SIMPLE_BPM = 80;
  const NOTE_BEATS = 2;
  const NOTE_GATE = 0.95;
  const MELODIC_BEATS = 1;
  const MELODIC_GATE = 0.85;
  const HARMONIC_GAP_BEATS = 0.35;
  const HARMONIC_BEATS = 2;
  const BLOCK_BEATS = 2;
  const BLOCK_GATE = 0.92;
  const BROKEN_GAP_BEATS = 0.3;
  const BROKEN_BEATS = 0.75;
  const BROKEN_GATE = 0.88;
  const MIN_HOLD_SEC = 0.03;

  function emptyState() {
    return {
      version: 1,
      records: {},
      streak: 0,
      lastStudyDate: "",
      category: "all",
      sessions: {}
    };
  }

  function localDateString(date) {
    const value = date instanceof Date ? date : new Date();
    const month = String(value.getMonth() + 1).padStart(2, "0");
    const day = String(value.getDate()).padStart(2, "0");
    return `${value.getFullYear()}-${month}-${day}`;
  }

  function addDays(isoDate, days) {
    const parts = String(isoDate || "").split("-").map(Number);
    const year = parts[0];
    const month = parts[1];
    const day = parts[2];
    const date = Number.isFinite(year) && Number.isFinite(month) && Number.isFinite(day)
      ? new Date(year, month - 1, day)
      : new Date();
    date.setDate(date.getDate() + days);
    return localDateString(date);
  }

  function roundTime(seconds) {
    return Math.round(seconds * 10000) / 10000;
  }

  function beatSeconds(bpm) {
    const tempo = Number(bpm);
    const safe = Number.isFinite(tempo) && tempo > 0 ? tempo : SIMPLE_BPM;
    return 60 / safe;
  }

  function safeBeats(value) {
    const beats = Number(value);
    return Number.isFinite(beats) && beats > 0 ? beats : 1;
  }

  function gateFraction(value) {
    const gate = Number(value);
    if (!Number.isFinite(gate) || gate <= 0) return 0.9;
    return Math.min(1, gate);
  }

  function velocityGain(value) {
    const velocity = Number(value);
    if (!Number.isFinite(velocity) || velocity <= 0) return 0.8;
    const gain = velocity > 1 ? velocity / 127 : velocity;
    return Math.max(0.05, Math.min(1, Math.round(gain * 1000) / 1000));
  }

  function cleanMidi(list) {
    if (!Array.isArray(list)) return [];
    const notes = [];
    list.forEach((value) => {
      const midi = Math.round(Number(value));
      if (Number.isFinite(midi) && midi >= 0 && midi <= 127) notes.push(midi);
    });
    return notes;
  }

  function expandEventList(list, bpm) {
    const beat = beatSeconds(bpm);
    let cursor = 0;
    const events = [];
    (Array.isArray(list) ? list : []).forEach((item) => {
      const beats = safeBeats(item && item.beats);
      const midi = cleanMidi(item && item.midi);
      if (midi.length) {
        events.push({
          midi,
          startSec: roundTime(cursor * beat),
          holdSec: roundTime(Math.max(MIN_HOLD_SEC, beats * beat * gateFraction(item && item.gate))),
          velocity: velocityGain(item && item.velocity)
        });
      }
      cursor += beats;
    });
    return { events, durationSec: roundTime(cursor * beat) };
  }

  function simpleEvents(audio) {
    const beat = beatSeconds(SIMPLE_BPM);
    const midi = cleanMidi(audio.midi);
    if (!midi.length) return { events: [], durationSec: 0 };
    if (audio.play === "melodic_then_harmonic") {
      const events = midi.map((note, index) => ({
        midi: [note],
        startSec: roundTime(index * MELODIC_BEATS * beat),
        holdSec: roundTime(Math.max(MIN_HOLD_SEC, MELODIC_BEATS * beat * MELODIC_GATE)),
        velocity: 0.8
      }));
      const harmStart = midi.length * MELODIC_BEATS * beat + HARMONIC_GAP_BEATS * beat;
      const unique = [];
      midi.forEach((note) => {
        if (!unique.includes(note)) unique.push(note);
      });
      const harmHold = Math.max(MIN_HOLD_SEC, HARMONIC_BEATS * beat * 0.95);
      events.push({
        midi: unique,
        startSec: roundTime(harmStart),
        holdSec: roundTime(harmHold),
        velocity: 0.84
      });
      return { events, durationSec: roundTime(harmStart + harmHold) };
    }
    if (audio.play === "block_then_broken") {
      const blockHold = Math.max(MIN_HOLD_SEC, BLOCK_BEATS * beat * BLOCK_GATE);
      const events = [{
        midi: midi.slice(),
        startSec: 0,
        holdSec: roundTime(blockHold),
        velocity: 0.84
      }];
      const brokenStart = BLOCK_BEATS * beat + BROKEN_GAP_BEATS * beat;
      midi.forEach((note, index) => {
        events.push({
          midi: [note],
          startSec: roundTime(brokenStart + index * BROKEN_BEATS * beat),
          holdSec: roundTime(Math.max(MIN_HOLD_SEC, BROKEN_BEATS * beat * BROKEN_GATE)),
          velocity: 0.78
        });
      });
      return {
        events,
        durationSec: roundTime(brokenStart + midi.length * BROKEN_BEATS * beat)
      };
    }
    const holdSec = Math.max(MIN_HOLD_SEC, NOTE_BEATS * beat * NOTE_GATE);
    return {
      events: [{
        midi: midi.slice(),
        startSec: 0,
        holdSec: roundTime(holdSec),
        velocity: 0.82
      }],
      durationSec: roundTime(NOTE_BEATS * beat)
    };
  }

  function buildFrames(events) {
    const points = new Set([0]);
    events.forEach((event) => {
      points.add(roundTime(event.startSec));
      points.add(roundTime(event.startSec + event.holdSec));
    });
    const times = Array.from(points).sort((a, b) => a - b);
    return times.map((time, index) => {
      const midi = [];
      events.forEach((event) => {
        const sounding = event.startSec <= time + 0.0001 && event.startSec + event.holdSec > time + 0.001;
        if (!sounding) return;
        event.midi.forEach((note) => {
          if (!midi.includes(note)) midi.push(note);
        });
      });
      const next = index + 1 < times.length ? times[index + 1] : time;
      return {
        t: time,
        midi,
        durationMs: Math.max(70, Math.round((next - time) * 1000))
      };
    });
  }

  function expandCardAudio(audio) {
    if (!audio || typeof audio !== "object") return null;
    let expanded = null;
    if (audio.type === "sequence" || audio.type === "progression" || (audio.type === "rhythm" && Array.isArray(audio.events))) {
      expanded = expandEventList(audio.events, audio.bpm);
    } else if (audio.type === "rhythm" && Array.isArray(audio.layers)) {
      const layers = audio.layers.map((list) => expandEventList(list, audio.bpm));
      const events = [];
      layers.forEach((layer) => {
        events.push(...layer.events);
      });
      events.sort((a, b) => a.startSec - b.startSec);
      const durationSec = layers.reduce((max, layer) => Math.max(max, layer.durationSec), 0);
      expanded = { events, durationSec };
    } else if (audio.type === "note" || audio.type === "interval" || audio.type === "chord") {
      expanded = simpleEvents(audio);
    }
    if (!expanded || !expanded.events.length) return null;
    expanded.events.sort((a, b) => a.startSec - b.startSec || a.midi[0] - b.midi[0]);
    const soundedUntil = expanded.events.reduce((max, event) => Math.max(max, event.startSec + event.holdSec), 0);
    expanded.durationSec = roundTime(Math.max(expanded.durationSec, soundedUntil));
    expanded.frames = buildFrames(expanded.events);
    expanded.description = typeof audio.description === "string" ? audio.description : "";
    return expanded;
  }

  function clampEase(value) {
    const ease = Number.isFinite(Number(value)) ? Number(value) : 2.5;
    return Math.round(Math.max(1.3, ease) * 1000) / 1000;
  }

  /* SM-2 ease update. Again = 1, Good = 4, Easy = 5.
     First Easy review waits 3 days so it is distinct from Good (1 day). */
  function gradeRecord(record, grade, today) {
    const current = record && typeof record === "object" ? record : {};
    const quality = grade === "easy" ? 5 : grade === "good" ? 4 : 1;
    const delta = 0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02);
    const ease = clampEase((Number(current.ease) || 2.5) + delta);
    let repetitions = Math.max(0, Math.round(Number(current.repetitions) || 0));
    let interval = Math.max(0, Math.round(Number(current.interval) || 0));
    let lapses = Math.max(0, Math.round(Number(current.lapses) || 0));
    if (quality < 3) {
      repetitions = 0;
      interval = 1;
      lapses += 1;
    } else if (repetitions === 0) {
      repetitions = 1;
      interval = grade === "easy" ? 3 : 1;
    } else if (repetitions === 1) {
      repetitions = 2;
      interval = grade === "easy" ? 8 : 6;
    } else {
      repetitions += 1;
      const factor = grade === "easy" ? ease * 1.3 : ease;
      interval = Math.max(1, Math.round(interval * factor));
    }
    return {
      ease,
      interval,
      repetitions,
      lapses,
      due: addDays(today, interval)
    };
  }

  function nextStreak(streak, lastStudyDate, today) {
    const current = Math.max(0, Math.round(Number(streak) || 0));
    if (lastStudyDate === today) return { streak: current, lastStudyDate: today };
    const yesterday = addDays(today, -1);
    return {
      streak: lastStudyDate === yesterday ? current + 1 : 1,
      lastStudyDate: today
    };
  }

  const KEYBOARD_LOW = 48;
  const KEYBOARD_HIGH = 84;
  const WELCOME_AUDIO = {
    type: "progression",
    bpm: 84,
    description: "I, V, vi, IV",
    events: [
      { midi: [60, 64, 67], beats: 2, velocity: 96, gate: 0.9 },
      { midi: [67, 71, 74], beats: 2, velocity: 96, gate: 0.9 },
      { midi: [69, 72, 76], beats: 2, velocity: 90, gate: 0.9 },
      { midi: [65, 69, 72], beats: 2, velocity: 96, gate: 0.9 }
    ]
  };

  function fitMidiRange(notes, low, high) {
    const floor = Number.isFinite(low) ? low : KEYBOARD_LOW;
    const ceiling = Number.isFinite(high) ? high : KEYBOARD_HIGH;
    let midi = cleanMidi(notes);
    if (!midi.length) return midi;
    let guard = 0;
    while (Math.min.apply(null, midi) < floor && guard < 8) {
      midi = midi.map((note) => note + 12);
      guard += 1;
    }
    guard = 0;
    while (Math.max.apply(null, midi) > ceiling && Math.min.apply(null, midi) - 12 >= floor && guard < 8) {
      midi = midi.map((note) => note - 12);
      guard += 1;
    }
    return midi;
  }

  function isExtremeKeyboard(card) {
    if (!card || card.category !== "Keyboard" || !card.audio || !Array.isArray(card.audio.midi)) return false;
    return card.audio.midi.some((midi) => midi < KEYBOARD_LOW || midi > KEYBOARD_HIGH);
  }

  const TOPICS = [
    { id: "intervals", title: "Intervals", level: 1, categories: ["Intervals"] },
    { id: "triads", title: "Triads", level: 2, categories: ["Chords"] },
    { id: "keys", title: "Key signatures", level: 3, categories: ["Key Signatures", "Circle of Fifths"] },
    { id: "scales", title: "Scales", level: 4, categories: ["Scales & Modes", "Scales in 12 Keys"] },
    { id: "functions", title: "Chord functions", level: 5, categories: ["Diatonic Chords", "Progressions & Cadences", "Harmony"] },
    { id: "notation", title: "Notation", level: 6, categories: ["Notation", "Rhythm", "Dynamics & Articulation", "Tempo & Terms"] },
    { id: "keyboard", title: "The keyboard", level: 7, categories: ["Keyboard"] },
    { id: "technique", title: "Technique", level: 8, categories: ["Arpeggios in 12 Keys", "Fingering Technique", "Form & Style"] }
  ];

  const VI_AUDIO = {
    type: "chord",
    play: "block",
    midi: [69, 72, 76],
    description: "A minor, held"
  };
  const TWO_FIVE_AUDIO = {
    type: "progression",
    bpm: 84,
    description: "ii, V, I",
    events: [
      { midi: [62, 65, 69], beats: 2, velocity: 90, gate: 0.9 },
      { midi: [67, 71, 74, 77], beats: 2, velocity: 96, gate: 0.9 },
      { midi: [60, 64, 67], beats: 2, velocity: 96, gate: 0.9 }
    ]
  };

  function topicOf(card) {
    const category = card && card.category;
    for (let i = 0; i < TOPICS.length; i += 1) {
      if (TOPICS[i].categories.indexOf(category) !== -1) return TOPICS[i];
    }
    return null;
  }

  function pathFor(goal) {
    const paths = {
      intervals: ["intervals", "triads", "scales", "keys", "functions", "notation", "keyboard", "technique"],
      scales: ["scales", "keys", "intervals", "triads", "functions", "notation", "keyboard", "technique"],
      keys: ["keys", "scales", "notation", "intervals", "triads", "functions", "keyboard", "technique"],
      functions: ["functions", "triads", "keys", "scales", "intervals", "notation", "keyboard", "technique"],
      reading: ["notation", "keyboard", "intervals", "keys", "triads", "scales", "functions", "technique"]
    };
    return paths[goal] || ["triads", "functions", "intervals", "scales", "keys", "notation", "keyboard", "technique"];
  }

  function focusTopic(goal) {
    const id = pathFor(goal)[0];
    for (let i = 0; i < TOPICS.length; i += 1) {
      if (TOPICS[i].id === id) return TOPICS[i];
    }
    return TOPICS[0];
  }

  function cardInTopic(card, category) {
    if (!card) return false;
    if (!category || category === "all") return true;
    if (String(category).indexOf("topic:") === 0) {
      const topicId = String(category).slice(6);
      const topic = TOPICS.find((item) => item.id === topicId);
      return Boolean(topic && topic.categories.indexOf(card.category) !== -1);
    }
    return card.category === category;
  }

  function goalRank(card, profile) {
    if (!profile) return 0;
    if (isExtremeKeyboard(card)) return 100;
    const topic = topicOf(card);
    const path = pathFor(profile.goal);
    const index = topic ? path.indexOf(topic.id) : -1;
    let rank = index < 0 ? path.length : index;
    if (topic && topic.id === "keyboard") {
      const midi = card.audio && Array.isArray(card.audio.midi) ? card.audio.midi[0] : null;
      if (!(Number.isFinite(midi) && midi >= 60 && midi <= 72)) rank += 1;
    }
    return rank;
  }

  function topicMastery(cards, records) {
    const list = Array.isArray(cards) ? cards : [];
    const book = records || {};
    return TOPICS.map((topic) => {
      const members = list.filter((card) => card && topic.categories.indexOf(card.category) !== -1);
      const known = members.filter((card) => book[card.id] && book[card.id].repetitions >= 1).length;
      return { id: topic.id, title: topic.title, level: topic.level, total: members.length, known };
    });
  }

  function heardExample(card) {
    if (!card) return null;
    const id = card.id || "";
    if (id === "chord-minor") return { line: "Heard in: the vi of a I–V–vi–IV loop", audio: VI_AUDIO };
    if (id === "prog-ii-v-i" || id === "chord-dom7" || id === "fn-dominant") {
      return { line: "Heard in: a ii–V–I turnaround", audio: TWO_FIVE_AUDIO };
    }
    if (id === "chord-major" || id === "prog-i-iv-v" || id === "prog-i-vi-iv-v" || id === "dia-c-major-triads" || card.category === "Chords" || card.category === "Progressions & Cadences" || card.category === "Diatonic Chords") {
      return { line: "Heard in: I–V–vi–IV pop loop", audio: WELCOME_AUDIO };
    }
    if (id === "int-major-3rd" || id === "int-minor-3rd") {
      return {
        line: "Heard in: the color of a triad",
        audio: {
          type: "chord",
          play: "block",
          midi: id === "int-minor-3rd" ? [60, 63, 67] : [60, 64, 67],
          description: id === "int-minor-3rd" ? "C minor triad" : "C major triad"
        }
      };
    }
    return null;
  }

  function starterIds(profile) {
    const returning = profile && (profile.level === "returning" || profile.level === "intermediate");
    const goal = profile && profile.goal;
    if (goal === "reading") {
      return returning
        ? ["key-c4", "key-e4", "key-g4", "int-major-3rd", "int-perfect-5th", "int-octave", "not-treble-clef", "not-key-signature"]
        : ["key-c4", "key-d4", "key-e4", "key-f4", "key-g4", "int-major-2nd", "int-major-3rd", "int-perfect-5th"];
    }
    if (goal === "intervals") {
      return returning
        ? ["int-major-3rd", "int-minor-3rd", "int-tritone", "int-minor-6th", "int-minor-7th", "int-major-7th", "int-octave", "int-perfect-4th"]
        : ["int-major-2nd", "int-major-3rd", "int-minor-3rd", "int-perfect-4th", "int-perfect-5th", "int-octave", "int-minor-2nd", "int-tritone"];
    }
    if (goal === "scales") {
      return returning
        ? ["scale-harmonic-minor", "scale-melodic-minor", "scale-blues", "mode-dorian", "mode-mixolydian", "ks-d-major", "ks-a-major", "cof-circle"]
        : ["scale-major", "scale-natural-minor", "scale-major-pentatonic", "scale-minor-pentatonic", "ks-c-major", "ks-g-major", "int-major-2nd", "int-minor-3rd"];
    }
    if (goal === "keys") {
      return returning
        ? ["ks-a-major", "ks-e-major", "ks-bb-major", "ks-eb-major", "cof-relative", "cof-parallel", "scale-major", "not-key-signature"]
        : ["ks-c-major", "ks-g-major", "ks-f-major", "ks-d-major", "not-key-signature", "not-sharp", "not-flat", "cof-circle"];
    }
    if (goal === "functions") {
      return returning
        ? ["prog-ii-v-i", "cad-authentic", "cad-deceptive", "fn-dominant", "dia-g-major-sevenths", "chord-dom7", "neap-function", "cof-key-relationships"]
        : ["fn-tonic", "fn-subdominant", "fn-dominant", "dia-c-major-triads", "prog-i-iv-v", "cad-authentic", "chord-major", "chord-minor"];
    }
    if (returning) {
      return ["chord-dom7", "chord-maj7", "chord-m7", "inv-first", "dia-g-major-sevenths", "prog-ii-v-i", "cad-authentic", "fn-dominant"];
    }
    return ["chord-major", "chord-minor", "chord-dim", "inv-root", "dia-c-major-triads", "prog-i-iv-v", "fn-tonic", "fn-dominant"];
  }

  function starterQueue(options) {
    const cards = Array.isArray(options && options.cards) ? options.cards : [];
    const known = new Set(cards.map((card) => card && card.id));
    const sessionSize = Math.max(1, Math.round(Number(options && options.sessionSize) || SESSION_SIZE));
    const queue = starterIds(options && options.profile).filter((id) => known.has(id)).slice(0, sessionSize);
    return { queue, dueCount: 0, newCount: queue.length };
  }

  function buildQueue(options) {
    const cards = Array.isArray(options && options.cards) ? options.cards : [];
    const records = (options && options.records) || {};
    const category = (options && options.category) || "all";
    const today = options && options.today;
    const sessionSize = Math.max(1, Math.round(Number(options && options.sessionSize) || SESSION_SIZE));
    const exclude = options && options.excludeIds instanceof Set
      ? options.excludeIds
      : new Set(Array.isArray(options && options.excludeIds) ? options.excludeIds : []);
    const due = [];
    const fresh = [];
    cards.forEach((card, index) => {
      if (!card || typeof card.id !== "string" || exclude.has(card.id)) return;
      if (!cardInTopic(card, category)) return;
      const record = records[card.id];
      if (!record) {
        fresh.push({ id: card.id, index, rank: goalRank(card, options && options.profile) });
        return;
      }
      if (typeof record.due === "string" && record.due <= today) {
        due.push({ id: card.id, index, due: record.due });
      }
    });
    due.sort((a, b) => a.due.localeCompare(b.due) || a.index - b.index);
    fresh.sort((a, b) => a.rank - b.rank || a.index - b.index);
    const queue = due.slice(0, sessionSize).map((item) => item.id);
    const room = Math.max(0, sessionSize - queue.length);
    fresh.slice(0, room).forEach((item) => queue.push(item.id));
    return {
      queue,
      dueCount: Math.min(due.length, sessionSize),
      newCount: Math.max(0, queue.length - Math.min(due.length, sessionSize))
    };
  }

  function advanceSession(session, cardId, grade) {
    const queue = Array.isArray(session && session.queue) ? session.queue.slice() : [];
    const requeues = { ...((session && session.requeues) || {}) };
    const index = Math.max(0, Math.round(Number(session && session.index) || 0));
    if (grade === "again") {
      const seen = Math.max(0, Math.round(Number(requeues[cardId]) || 0));
      if (seen < REQUEUE_LIMIT) {
        requeues[cardId] = seen + 1;
        const insertAt = Math.min(queue.length, index + 4);
        queue.splice(insertAt, 0, cardId);
      }
    }
    return {
      date: session && session.date,
      queue,
      index: index + 1,
      requeues
    };
  }

  function normalizeState(raw) {
    const base = emptyState();
    if (!raw || typeof raw !== "object") return base;
    const records = {};
    if (raw.records && typeof raw.records === "object") {
      Object.entries(raw.records).forEach(([id, record]) => {
        if (!record || typeof record !== "object") return;
        if (typeof record.due !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(record.due)) return;
        records[id] = {
          ease: clampEase(record.ease),
          interval: Math.max(0, Math.round(Number(record.interval) || 0)),
          repetitions: Math.max(0, Math.round(Number(record.repetitions) || 0)),
          lapses: Math.max(0, Math.round(Number(record.lapses) || 0)),
          due: record.due
        };
      });
    }
    const sessions = {};
    if (raw.sessions && typeof raw.sessions === "object") {
      Object.entries(raw.sessions).forEach(([key, session]) => {
        if (!session || typeof session !== "object" || typeof session.date !== "string") return;
        const queue = Array.isArray(session.queue) ? session.queue.filter((id) => typeof id === "string") : [];
        const requeues = {};
        if (session.requeues && typeof session.requeues === "object") {
          Object.entries(session.requeues).forEach(([id, count]) => {
            const times = Number(count);
            if (Number.isFinite(times)) requeues[id] = Math.max(0, Math.round(times));
          });
        }
        sessions[key] = {
          date: session.date,
          queue,
          index: Math.max(0, Math.round(Number(session.index) || 0)),
          requeues
        };
      });
    }
    return {
      version: 1,
      records,
      streak: Math.max(0, Math.round(Number(raw.streak) || 0)),
      lastStudyDate: typeof raw.lastStudyDate === "string" ? raw.lastStudyDate : "",
      category: typeof raw.category === "string" && raw.category ? raw.category : "all",
      sessions
    };
  }

  const SHARP_NAMES = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];
  const FLAT_NAMES = ["C", "D♭", "D", "E♭", "E", "F", "G♭", "G", "A♭", "A", "B♭", "B"];
  const FLAT_KEYS = { 1: true, 3: true, 5: true, 8: true, 10: true };
  const DEGREE_NAMES = ["I", "♭II", "II", "♭III", "III", "IV", "♭V", "V", "♭VI", "VI", "♭VII", "VII"];
  const CHORD_SHAPES = [
    { suffix: "maj7", intervals: [0, 4, 7, 11] },
    { suffix: "m7♭5", intervals: [0, 3, 6, 10] },
    { suffix: "m7", intervals: [0, 3, 7, 10] },
    { suffix: "7", intervals: [0, 4, 7, 10] },
    { suffix: "dim7", intervals: [0, 3, 6, 9] },
    { suffix: "m6", intervals: [0, 3, 7, 9] },
    { suffix: "6", intervals: [0, 4, 7, 9] },
    { suffix: "aug", intervals: [0, 4, 8] },
    { suffix: "dim", intervals: [0, 3, 6] },
    { suffix: "m", intervals: [0, 3, 7] },
    { suffix: "", intervals: [0, 4, 7] }
  ];
  const KEYBOARD_LEGEND = [
    { role: "root", label: "Root" },
    { role: "third", label: "3rd" },
    { role: "fifth", label: "5th" },
    { role: "other", label: "Other tones labeled" },
    { role: "shared", label: "Ring = shared with the previous chord" }
  ];

  function pitchClass(midi) {
    return ((midi % 12) + 12) % 12;
  }

  function uniquePcs(midi) {
    const pcs = [];
    midi.forEach((note) => {
      const pc = pitchClass(note);
      if (pcs.indexOf(pc) === -1) pcs.push(pc);
    });
    return pcs;
  }

  function toneRole(interval) {
    if (interval === 0) return { role: "root", label: "R" };
    if (interval === 3 || interval === 4) return { role: "third", label: "3" };
    if (interval === 6) return { role: "fifth", label: "♭5" };
    if (interval === 7) return { role: "fifth", label: "5" };
    if (interval === 8) return { role: "fifth", label: "♯5" };
    if (interval === 1 || interval === 2) return { role: "other", label: "2" };
    if (interval === 5) return { role: "other", label: "4" };
    if (interval === 9) return { role: "other", label: "6" };
    if (interval === 10) return { role: "other", label: "♭7" };
    if (interval === 11) return { role: "other", label: "7" };
    return { role: "other", label: String(interval) };
  }

  function analyzeChord(midi) {
    const pcs = uniquePcs(midi);
    const bass = pitchClass(Math.min.apply(null, midi));
    let best = null;
    pcs.forEach((root) => {
      const intervals = pcs.map((pc) => (pc - root + 12) % 12).sort((a, b) => a - b);
      CHORD_SHAPES.forEach((shape) => {
        const extra = intervals.filter((interval) => shape.intervals.indexOf(interval) === -1);
        const missing = shape.intervals.filter((interval) => intervals.indexOf(interval) === -1);
        const seventh = shape.intervals.indexOf(10) !== -1 || shape.intervals.indexOf(11) !== -1;
        if (extra.length) return;
        if (missing.length && !(seventh && missing.length === 1 && missing[0] === 7)) return;
        const score = (shape.intervals.length - missing.length) * 10 + (root === bass ? 2 : 0);
        if (!best || score > best.score) best = { root, suffix: shape.suffix, score };
      });
    });
    if (!best) best = { root: bass, suffix: "", score: 0 };
    return best;
  }

  function spell(pc, keyPc) {
    const names = FLAT_KEYS[keyPc] ? FLAT_NAMES : SHARP_NAMES;
    return names[pitchClass(pc)];
  }

  function chordSymbol(root, suffix, keyPc) {
    return `${spell(root, keyPc)}${suffix}`;
  }

  function numeralFor(root, suffix, keyPc) {
    const degree = DEGREE_NAMES[(root - keyPc + 12) % 12];
    const minor = suffix.indexOf("m") === 0 || suffix.indexOf("dim") === 0;
    let numeral = minor ? degree.toLowerCase() : degree;
    if (suffix.indexOf("dim") === 0) numeral += "°";
    else if (suffix === "aug") numeral += "+";
    if (suffix.indexOf("7") !== -1) numeral += "7";
    return numeral;
  }

  function numeralsFromText(text) {
    const token = "[b♭#♯]?(?:vii|vi|iv|iii|ii|v|i)";
    const match = String(text || "").match(new RegExp(`(${token}(?:\\s*[–\\-—]\\s*${token})+)`, "i"));
    if (!match) return null;
    return match[1].split(/\s*[–\-—]\s*/).map((part) => part.trim().replace(/^b(?=[ivx])/i, "♭").replace(/^#/, "♯"));
  }

  function detectKey(chords) {
    let best = 0;
    let bestScore = -1;
    for (let key = 0; key < 12; key += 1) {
      const scale = [0, 2, 4, 5, 7, 9, 11].map((interval) => (interval + key) % 12);
      let score = 0;
      chords.forEach((chord, index) => {
        chord.pcs.forEach((pc) => {
          if (scale.indexOf(pc) !== -1) score += 1;
        });
        if (chord.root === key && (index === 0 || index === chords.length - 1)) score += 3;
      });
      if (score > bestScore) {
        bestScore = score;
        best = key;
      }
    }
    return best;
  }

  function isScaleLine(events) {
    if (events.length < 5 || !events.every((event) => event.midi.length === 1)) return false;
    let steps = 0;
    for (let i = 1; i < events.length; i += 1) {
      const leap = Math.abs(events[i].midi[0] - events[i - 1].midi[0]);
      if (leap === 1 || leap === 2) steps += 1;
    }
    return steps >= events.length - 2;
  }

  function harmonicSteps(events) {
    if (isScaleLine(events)) {
      const midi = [];
      events.forEach((event) => {
        if (midi.indexOf(event.midi[0]) === -1) midi.push(event.midi[0]);
      });
      return { kind: "scale", steps: [{ midi }] };
    }
    const fullest = events.reduce((best, event) => (event.midi.length > best.midi.length ? event : best), events[0]);
    const oneChord = fullest.midi.length >= 2 && events.every((event) => (
      event.midi.every((note) => fullest.midi.some((other) => pitchClass(other) === pitchClass(note)))
    ));
    if (oneChord) return { kind: fullest.midi.length === 2 ? "interval" : "chord", steps: [{ midi: fullest.midi.slice() }] };
    if (events.every((event) => event.midi.length === 1)) {
      const midi = [];
      events.forEach((event) => {
        if (midi.indexOf(event.midi[0]) === -1) midi.push(event.midi[0]);
      });
      if (midi.length === 1) return { kind: "note", steps: [{ midi }] };
      if (midi.length === 2) return { kind: "interval", steps: [{ midi }] };
    }
    const steps = [];
    events.forEach((event) => {
      if (!event.midi.length) return;
      const key = uniquePcs(event.midi).sort((a, b) => a - b).join(",");
      if (steps.length && steps[steps.length - 1].key === key) return;
      if (steps.length && event.midi.length === 1) {
        const previous = uniquePcs(steps[steps.length - 1].midi);
        if (event.midi.every((note) => previous.indexOf(pitchClass(note)) !== -1)) return;
      }
      steps.push({ key, midi: event.midi.slice() });
    });
    return { kind: steps.length > 1 ? "progression" : "chord", steps };
  }

  function chooseWindow(midis, exact, kind) {
    if (!midis.length) return { low: 60, high: 72, fold: false };
    const lowNote = Math.min.apply(null, midis);
    const highNote = Math.max.apply(null, midis);
    if (exact) {
      let low = lowNote - pitchClass(lowNote);
      let high = low + 12;
      if (highNote > high) high = highNote + (pitchClass(highNote) === 0 ? 0 : 12 - pitchClass(highNote));
      if (high <= low) high = low + 12;
      return { low, high };
    }
    let low = lowNote - pitchClass(lowNote);
    let high = pitchClass(highNote) === 0 ? highNote : highNote + (12 - pitchClass(highNote));
    if (high - low < 12) high = low + 12;
    if (kind === "scale" && high - low <= 24) return { low, high };
    if (high - low > 12) return { low: 60, high: 72 };
    return { low, high };
  }

  /* Keep a common tone where it is. Move the other voices to the nearest
     chord tone inside C4–C5, so the next chord does not snap back to root
     position in a new octave. */
  function notesInWindow(pc) {
    const found = [];
    for (let note = 60; note <= 72; note += 1) {
      if (pitchClass(note) === pc) found.push(note);
    }
    return found;
  }

  function rootPosition(root, pcs) {
    const rootMidi = 60 + pitchClass(root);
    return pcs.map((pc) => {
      let note = rootMidi + ((pc - root + 12) % 12);
      if (note > 72) note -= 12;
      return note;
    }).filter((note, index, list) => list.indexOf(note) === index).sort((a, b) => a - b);
  }

  function assignCost(from, to) {
    const voices = from.slice().sort((a, b) => a - b);
    const targets = to.slice();
    let best = Infinity;
    const used = [];
    function walk(index, cost) {
      if (cost >= best) return;
      if (index === voices.length) {
        let extra = cost;
        targets.forEach((note, target) => {
          if (used.indexOf(target) !== -1) return;
          let near = Infinity;
          voices.forEach((voice) => { near = Math.min(near, Math.abs(voice - note)); });
          extra += near;
        });
        if (extra < best) best = extra;
        return;
      }
      let matched = false;
      targets.forEach((note, target) => {
        if (used.indexOf(target) !== -1) return;
        matched = true;
        used.push(target);
        walk(index + 1, cost + Math.abs(voices[index] - note));
        used.pop();
      });
      if (!matched) walk(voices.length, cost);
    }
    walk(0, 0);
    return best;
  }

  function voiceLead(previous, pcs) {
    const choices = pcs.map((pc) => notesInWindow(pc));
    let best = null;
    let bestCost = Infinity;
    const chosen = [];
    function walk(index) {
      if (index === choices.length) {
        const cost = assignCost(previous, chosen);
        if (cost < bestCost) {
          bestCost = cost;
          best = chosen.slice();
        }
        return;
      }
      choices[index].forEach((note) => {
        if (chosen.indexOf(note) !== -1) return;
        chosen.push(note);
        walk(index + 1);
        chosen.pop();
      });
    }
    walk(0);
    return (best || []).slice().sort((a, b) => a - b);
  }

  function placeNote(midi, low, high) {
    if (midi >= low && midi <= high) return midi;
    let best = null;
    for (let note = low; note <= high; note += 1) {
      if (pitchClass(note) !== pitchClass(midi)) continue;
      if (best === null || Math.abs(note - midi) < Math.abs(best - midi)) best = note;
    }
    return best === null ? midi : best;
  }

  /* One short keyboard for a card: C to C, centered on middle C when the
     notes live near it. Chord tones keep their jobs (root, 3rd, 5th, and
     anything else labeled). A progression lists every change. */
  function keyboardDiagram(audio, hintText) {
    const spec = expandCardAudio(audio);
    if (!spec) return null;
    const exact = audio.type === "note";
    const events = spec.events.map((event) => ({
      midi: exact ? event.midi.slice() : fitMidiRange(event.midi)
    }));
    const picture = harmonicSteps(events);
    const analyzed = picture.steps.map((step) => {
      const chord = analyzeChord(step.midi);
      return { pcs: uniquePcs(step.midi), root: chord.root, suffix: chord.suffix, source: step.midi.slice() };
    });
    let keys;
    let chords;
    if (picture.kind === "progression") {
      keys = { low: 60, high: 72 };
      let previous = null;
      chords = analyzed.map((chord) => {
        const midi = previous ? voiceLead(previous, chord.pcs) : rootPosition(chord.root, chord.pcs);
        const shared = previous
          ? chord.pcs.filter((pc) => previous.some((note) => pitchClass(note) === pc)).sort((a, b) => a - b)
          : [];
        previous = midi;
        return { midi, pcs: chord.pcs, root: chord.root, suffix: chord.suffix, shared, low: 60, high: 72 };
      });
    } else {
      const sounding = [];
      picture.steps.forEach((step) => {
        step.midi.forEach((note) => sounding.push(note));
      });
      keys = chooseWindow(sounding, exact, picture.kind);
      chords = analyzed.map((chord) => {
        const placed = [];
        chord.source.forEach((note) => {
          const midi = placeNote(note, keys.low, keys.high);
          if (placed.indexOf(midi) === -1) placed.push(midi);
        });
        placed.sort((a, b) => a - b);
        const named = analyzeChord(placed);
        return { midi: placed, pcs: uniquePcs(placed), root: named.root, suffix: named.suffix, shared: [], low: keys.low, high: keys.high };
      });
    }
    const keyPc = picture.kind === "progression" ? detectKey(chords) : chords[0].root;
    const written = picture.kind === "progression" ? numeralsFromText(hintText || (audio && audio.description) || "") : null;
    let numerals = written ? written.slice() : null;
    if (numerals && numerals.length + 1 === chords.length && chords[0].root === chords[chords.length - 1].root) {
      numerals = numerals.concat(numerals[0]);
    }
    if (numerals && numerals.length !== chords.length) numerals = null;
    const changes = chords.map((chord, index) => {
      let notes;
      if (picture.kind === "scale") {
        notes = chord.midi.map((midi, degree) => {
          const number = degree + 1;
          if (number === 1 || number === 8) return { midi, role: "root", label: String(number) };
          if (number === 3) return { midi, role: "third", label: "3" };
          if (number === 5) return { midi, role: "fifth", label: "5" };
          return { midi, role: "other", label: String(number) };
        });
      } else {
        notes = chord.midi.map((midi) => {
          const role = toneRole((pitchClass(midi) - chord.root + 12) % 12);
          return { midi, role: role.role, label: role.label };
        });
      }
      let name;
      if (picture.kind === "scale") name = notes.map((note) => spell(note.midi, keyPc)).join(" · ");
      else if (picture.kind === "note") {
        const midi = chord.midi[0];
        name = `${spell(midi, keyPc)}${Math.floor(midi / 12) - 1}`;
      } else if (picture.kind === "interval") {
        name = chord.midi.map((midi) => spell(midi, keyPc)).join("–");
        if (notes.length === 2 && pitchClass(notes[0].midi) === pitchClass(notes[1].midi) && notes[1].midi - notes[0].midi === 12) {
          notes[1] = { midi: notes[1].midi, role: "root", label: "8" };
        }
      } else name = chordSymbol(chord.root, chord.suffix, keyPc);
      const numeral = numerals ? numerals[index] : (picture.kind === "progression" ? numeralFor(chord.root, chord.suffix, keyPc) : "");
      return { numeral, name, notes, shared: chord.shared, low: chord.low, high: chord.high };
    });
    return {
      low: keys.low,
      high: keys.high,
      kind: picture.kind,
      legend: KEYBOARD_LEGEND,
      changes
    };
  }

  return {
    STORAGE_KEY,
    KEYBOARD_LOW,
    KEYBOARD_HIGH,
    WELCOME_AUDIO,
    SESSION_SIZE,
    MORE_SIZE,
    REQUEUE_LIMIT,
    SIMPLE_BPM,
    emptyState,
    localDateString,
    addDays,
    expandCardAudio,
    gradeRecord,
    nextStreak,
    fitMidiRange,
    isExtremeKeyboard,
    TOPICS,
    topicOf,
    focusTopic,
    topicMastery,
    heardExample,
    keyboardDiagram,
    starterQueue,
    buildQueue,
    advanceSession,
    normalizeState
  };
});
