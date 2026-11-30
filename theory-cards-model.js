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

  function goalRank(card, profile) {
    if (!profile) return 0;
    if (isExtremeKeyboard(card)) return 100;
    const category = card.category || "";
    const returning = profile.level === "returning" || profile.level === "intermediate";
    const midi = card.audio && Array.isArray(card.audio.midi) ? card.audio.midi[0] : null;
    const nearMiddle = Number.isFinite(midi) && midi >= 60 && midi <= 72;
    if (profile.goal === "reading") {
      if (category === "Keyboard") return nearMiddle ? 0 : 2;
      if (category === "Intervals") return 1;
      if (category === "Notation") return returning ? 1 : 3;
      return 4;
    }
    if (category === "Chords" || category === "Diatonic Chords" || category === "Progressions & Cadences") return 0;
    if (category === "Harmony") return 1;
    if (category === "Keyboard") return returning ? 9 : 6;
    return 3;
  }

  function starterIds(profile) {
    const returning = profile && (profile.level === "returning" || profile.level === "intermediate");
    const goal = profile && profile.goal;
    if (goal === "reading") {
      return returning
        ? ["key-c4", "key-e4", "key-g4", "int-major-3rd", "int-perfect-5th", "int-octave", "not-treble-clef", "not-key-signature"]
        : ["key-c4", "key-d4", "key-e4", "key-f4", "key-g4", "int-major-2nd", "int-major-3rd", "int-perfect-5th"];
    }
    if (returning) {
      return ["chord-dom7", "chord-maj7", "inv-first", "prog-ii-v-i", "prog-i-vi-iv-v", "cad-authentic", "dia-c-major-triads", "cad-half"];
    }
    return ["chord-major", "chord-minor", "dia-c-major-triads", "prog-i-iv-v", "prog-i-vi-iv-v", "prog-ii-v-i", "chord-dom7", "cad-authentic"];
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
      if (category !== "all" && card.category !== category) return;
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
    starterQueue,
    buildQueue,
    advanceSession,
    normalizeState
  };
});
