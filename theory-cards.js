/* Theory Cards mode.
   Playback is scheduled on the audio clock (Tone context timeouts, or one
   immediate pass of scheduleMidiChordAt with absolute start times).
   Wall-clock timers are only a fallback for key highlights. */
(function () {
  "use strict";

  const model = window.TheoryCardsModel;
  const productApi = window.TheoryCardsProduct;
  if (!model || !productApi) return;

  const LEVEL_COPY = {
    beginner: ["Beginner", "I can find middle C"],
    returning: ["Returning", "I played, then life happened"],
    intermediate: ["Intermediate", "I know some chords"]
  };
  const GOAL_COPY = {
    intervals: ["Intervals", "The distance between two notes"],
    triads: ["Triads", "Major and minor, by ear"],
    scales: ["Scales", "The pattern inside a key"],
    keys: ["Key signatures", "Sharps, flats, and relatives"],
    functions: ["Chord functions", "Tonic, subdominant, dominant"]
  };

  const state = {
    deck: null,
    cards: [],
    byId: new Map(),
    songs: [],
    songById: new Map(),
    srs: model.emptyState(),
    product: productApi.emptyProduct(),
    face: "front",
    view: "today",
    songId: "",
    decodeIndex: 0,
    explain: "",
    explainSource: "",
    playing: false,
    kbTarget: "card",
    playToken: 0,
    toneTimers: null,
    wallTimers: [],
    silenceTimer: 0,
    focusCard: false,
    animateFlip: false,
    studyId: "",
    whyOpen: false,
    heardOpen: false,
    onboardStep: 1,
    onboardLevel: "",
    onboardGoal: "",
    billing: null,
    waitlistNote: "",
    loaded: false,
    songsLoaded: false,
    error: "",
    pasteNote: "",
    skippedWelcome: false
  };

  let panel = null;
  let stage = null;
  let countEl = null;
  let meterEl = null;
  let categoryEl = null;
  let filterEl = null;
  let tabsEl = null;
  let pathEl = null;
  let layoutEl = null;

  function readStorage() {
    try {
      const raw = typeof safeStorageGet === "function"
        ? safeStorageGet(model.STORAGE_KEY)
        : window.localStorage.getItem(model.STORAGE_KEY);
      if (!raw) return model.emptyState();
      return model.normalizeState(JSON.parse(raw));
    } catch {
      return model.emptyState();
    }
  }

  function writeStorage() {
    const payload = JSON.stringify(state.srs);
    if (typeof safeStorageSet === "function") {
      safeStorageSet(model.STORAGE_KEY, payload);
      return;
    }
    try {
      window.localStorage.setItem(model.STORAGE_KEY, payload);
    } catch {
      // The session still works until the page closes.
    }
  }

  function readProduct() {
    try {
      const raw = typeof safeStorageGet === "function"
        ? safeStorageGet(productApi.STORAGE_KEY)
        : window.localStorage.getItem(productApi.STORAGE_KEY);
      if (!raw) return productApi.emptyProduct();
      return productApi.normalizeProduct(JSON.parse(raw));
    } catch {
      return productApi.emptyProduct();
    }
  }

  function writeProduct() {
    const payload = JSON.stringify(state.product);
    if (typeof safeStorageSet === "function") {
      safeStorageSet(productApi.STORAGE_KEY, payload);
      return;
    }
    try {
      window.localStorage.setItem(productApi.STORAGE_KEY, payload);
    } catch {
      // Local-only entitlement still applies until the tab closes.
    }
  }

  function today() {
    return model.localDateString();
  }

  function ensureSession() {
    const key = state.srs.category || "all";
    const date = today();
    const existing = state.srs.sessions[key];
    const hasToday = Boolean(existing && existing.date === date && Array.isArray(existing.queue));
    const gate = productApi.canOpenSession(state.product, date, key, hasToday);
    if (!gate.ok) return { blocked: true, session: null };
    if (hasToday) return { blocked: false, session: existing };
    const firstSitting = !Object.keys(state.srs.records).length && key === "all" && state.product.profile;
    const built = firstSitting
      ? model.starterQueue({
        cards: state.cards,
        profile: state.product.profile,
        sessionSize: model.SESSION_SIZE
      })
      : model.buildQueue({
        cards: state.cards,
        records: state.srs.records,
        category: key,
        today: date,
        sessionSize: model.SESSION_SIZE,
        profile: state.product.profile
      });
    const session = {
      date,
      queue: built.queue,
      index: 0,
      requeues: {}
    };
    state.srs.sessions[key] = session;
    writeStorage();
    return { blocked: false, session };
  }

  function currentCard(session) {
    if (!session) return null;
    while (session.index < session.queue.length && !state.byId.has(session.queue[session.index])) {
      session.index += 1;
    }
    const id = session.queue[session.index];
    return id ? state.byId.get(id) || null : null;
  }

  function clearScheduledAudio() {
    if (state.toneTimers && state.toneTimers.ctx) {
      state.toneTimers.ids.forEach((id) => {
        try {
          state.toneTimers.ctx.clearTimeout(id);
        } catch {
          // Already cleared.
        }
      });
    }
    state.toneTimers = null;
    state.wallTimers.forEach((id) => window.clearTimeout(id));
    state.wallTimers = [];
  }

  function stop() {
    state.playToken += 1;
    clearScheduledAudio();
    if (typeof releaseSamplerNotes === "function") releaseSamplerNotes();
    window.clearTimeout(state.silenceTimer);
    state.silenceTimer = window.setTimeout(() => {
      if (typeof releaseSamplerNotes === "function") releaseSamplerNotes();
    }, 180);
    if (typeof clearKeyboardHighlights === "function") clearKeyboardHighlights();
    state.playing = false;
    paintCardDiagrams([]);
    paintPlayButton();
  }

  function toneContext() {
    if (!window.Tone || typeof window.Tone.getContext !== "function") return null;
    const ctx = window.Tone.getContext();
    if (!ctx || typeof ctx.setTimeout !== "function" || typeof ctx.clearTimeout !== "function") return null;
    return ctx;
  }

  function playEvent(event, when) {
    if (typeof scheduleMidiChordAt === "function") {
      return scheduleMidiChordAt(event.midi, when, event.holdSec, event.velocity);
    }
    if (typeof scheduleSingleMidiNote !== "function") return false;
    let played = false;
    event.midi.forEach((midi) => {
      if (scheduleSingleMidiNote(midi, when, event.holdSec, event.velocity)) played = true;
    });
    return played;
  }

  const cardDiagrams = new WeakMap();

  function paintFrame(frame) {
    paintCardDiagrams(frame.midi);
    if (!frame.midi.length) {
      if (typeof clearKeyboardHighlights === "function") clearKeyboardHighlights();
      return;
    }
    if (typeof highlightKeyboard === "function") {
      highlightKeyboard(frame.midi, frame.durationMs, false);
    }
    if (document.body.dataset.activeMode === "cards") return;
    const lit = document.querySelector("#keyboard .piano-key.active");
    if (lit && typeof lit.scrollIntoView === "function") {
      lit.scrollIntoView({ block: "nearest", inline: "center" });
    }
  }

  function isWhiteKey(midi) {
    return [0, 2, 4, 5, 7, 9, 11].indexOf(((midi % 12) + 12) % 12) !== -1;
  }

  function buildKeys(low, high, notes, shared) {
    const whites = [];
    for (let midi = low; midi <= high; midi += 1) {
      if (isWhiteKey(midi)) whites.push(midi);
    }
    const keys = element("div", "theory-kb-keys");
    keys.style.setProperty("--whites", String(whites.length));
    const paint = (midi, className) => {
      const key = element("div", `theory-kb-key ${className}`);
      key.dataset.midi = String(midi);
      const note = notes.find((item) => item.midi === midi);
      const mark = element("span", "theory-kb-mark", note ? note.label : "");
      if (note) {
        key.classList.add(`is-${note.role}`);
        if (shared && shared.indexOf(((midi % 12) + 12) % 12) !== -1) key.classList.add("is-shared");
      }
      key.appendChild(mark);
      return key;
    };
    whites.forEach((midi) => keys.appendChild(paint(midi, "theory-kb-white")));
    for (let midi = low; midi <= high; midi += 1) {
      if (isWhiteKey(midi)) continue;
      const key = paint(midi, "theory-kb-black");
      const before = whites.filter((white) => white < midi).length;
      key.style.left = `calc((${before} - 0.34) * 100% / ${whites.length})`;
      keys.appendChild(key);
    }
    return keys;
  }

  function renderKeyboard(diagram, which) {
    const root = element("div", which === "heard" ? "theory-kb is-example" : "theory-kb");
    root.dataset.kb = which;
    cardDiagrams.set(root, diagram);
    const names = diagram.changes.map((change) => (change.numeral ? `${change.numeral} ${change.name}` : change.name));
    root.setAttribute("aria-label", `Keyboard. ${names.join(", ")}. Blue root, orange 3rd, green 5th.`);
    if (diagram.changes.length > 1) {
      const row = element("div", "theory-kb-row");
      diagram.changes.forEach((change, index) => {
        const cell = element("div", "theory-kb-cell");
        cell.dataset.change = String(index);
        if (change.numeral) cell.appendChild(element("span", "theory-kb-numeral", change.numeral));
        cell.appendChild(element("span", change.numeral ? "theory-kb-name" : "theory-kb-name is-solo", change.name));
        cell.appendChild(buildKeys(change.low, change.high, change.notes, change.shared));
        row.appendChild(cell);
      });
      root.appendChild(row);
    } else {
      const change = diagram.changes[0];
      if (change && change.name) root.appendChild(element("p", "theory-kb-title", change.name));
      if (change) root.appendChild(buildKeys(change.low || diagram.low, change.high || diagram.high, change.notes, change.shared));
    }
    const legendItems = legendForDiagram(diagram);
    if (legendItems.length) {
      const legend = element("p", "theory-kb-legend");
      legendItems.forEach((item) => {
        const chip = element("span", "theory-kb-legend-item");
        chip.appendChild(element("span", `theory-kb-swatch is-${item.role}`));
        chip.appendChild(document.createTextNode(item.label));
        legend.appendChild(chip);
      });
      root.appendChild(legend);
    }
    return root;
  }

  function legendForDiagram(diagram) {
    const roles = new Set();
    let shared = false;
    (diagram.changes || []).forEach((change) => {
      (change.notes || []).forEach((note) => roles.add(note.role));
      if (change.shared && change.shared.length) shared = true;
    });
    return (diagram.legend || []).filter((item) => {
      if (item.role === "shared") return shared;
      if (item.role === "other") return roles.has("other");
      return roles.has(item.role);
    });
  }

  function diagramStep(diagram, midi, previous) {
    if (!midi.length || diagram.changes.length < 2) return 0;
    const pcs = new Set(midi.map((note) => ((note % 12) + 12) % 12));
    const score = (change) => change.notes.reduce((sum, note) => sum + (pcs.has(((note.midi % 12) + 12) % 12) ? 1 : 0), 0);
    let index = Math.max(0, Math.min(previous, diagram.changes.length - 1));
    while (index < diagram.changes.length - 1 && score(diagram.changes[index + 1]) > score(diagram.changes[index])) {
      index += 1;
    }
    return index;
  }

  function markSounding(scope, sounding) {
    const pcs = new Set((sounding || []).map((note) => ((note % 12) + 12) % 12));
    scope.querySelectorAll(".theory-kb-key").forEach((key) => {
      const colored = key.classList.contains("is-root") || key.classList.contains("is-third") || key.classList.contains("is-fifth") || key.classList.contains("is-other");
      const pc = ((Number(key.dataset.midi) % 12) + 12) % 12;
      key.classList.toggle("is-sounding", colored && pcs.has(pc));
    });
  }

  function paintCardDiagrams(midi) {
    if (!panel) return;
    const notes = Array.isArray(midi) ? midi : [];
    panel.querySelectorAll(".theory-kb").forEach((el) => {
      const diagram = cardDiagrams.get(el);
      if (!diagram) return;
      if (notes.length && el.dataset.kb !== state.kbTarget) return;
      const cells = el.querySelectorAll(".theory-kb-cell");
      if (!cells.length) {
        markSounding(el, notes);
        return;
      }
      const previous = notes.length ? Number(el.dataset.step || 0) : 0;
      const index = notes.length ? diagramStep(diagram, notes, previous) : -1;
      if (notes.length) el.dataset.step = String(index);
      else el.dataset.step = "0";
      cells.forEach((cell, cellIndex) => {
        cell.classList.toggle("is-current", cellIndex === index);
        markSounding(cell, cellIndex === index ? notes : []);
      });
    });
  }

  function fitSpec(spec) {
    return {
      description: spec.description,
      durationSec: spec.durationSec,
      events: spec.events.map((event) => ({ ...event, midi: model.fitMidiRange(event.midi) })),
      frames: (spec.frames || []).map((frame) => ({ ...frame, midi: model.fitMidiRange(frame.midi) }))
    };
  }

  function scheduleSpec(spec, token) {
    const now = typeof getSchedulerNowSeconds === "function" ? getSchedulerNowSeconds() : 0;
    const origin = now + 0.04;
    const ctx = toneContext();
    const ids = [];

    const later = (delaySec, fn) => {
      if (ctx && delaySec > 0.02) {
        ids.push(ctx.setTimeout(() => {
          if (token !== state.playToken) return;
          fn();
        }, delaySec));
        return;
      }
      if (delaySec <= 0.02) {
        if (token === state.playToken) fn();
        return;
      }
      const timerId = window.setTimeout(() => {
        if (token !== state.playToken) return;
        fn();
      }, Math.round(delaySec * 1000));
      state.wallTimers.push(timerId);
    };

    if (!ctx) {
      spec.events.forEach((event) => {
        playEvent(event, origin + event.startSec);
      });
    } else {
      spec.events.forEach((event) => {
        const when = origin + event.startSec;
        later(when - now, () => playEvent(event, when));
      });
    }

    spec.frames.forEach((frame) => {
      later(origin + frame.t - now, () => paintFrame(frame));
    });
    later(spec.durationSec + 0.08, () => {
      if (token !== state.playToken) return;
      state.playing = false;
      if (typeof clearKeyboardHighlights === "function") clearKeyboardHighlights();
      paintCardDiagrams([]);
      paintPlayButton();
    });
    if (ctx) state.toneTimers = { ctx, ids };
  }

  async function playCard(card) {
    if (!card || !card.audio) return;
    const expanded = model.expandCardAudio(card.audio);
    if (!expanded) return;
    const spec = card.category === "Keyboard" ? expanded : fitSpec(expanded);
    stop();
    window.clearTimeout(state.silenceTimer);
    const token = ++state.playToken;
    const enginePromise = typeof ensureToneEngine === "function" ? ensureToneEngine() : Promise.resolve(false);
    if (typeof ensureAudio === "function") ensureAudio();
    state.playing = true;
    paintPlayButton();
    try {
      await enginePromise;
    } catch {
      // Highlights still run if the sampler cannot start.
    }
    if (token !== state.playToken) return;
    scheduleSpec(spec, token);
  }

  function paintPlayButton() {
    if (!panel) return;
    panel.querySelectorAll("[data-action='play'], [data-action='play-heard']").forEach((button) => {
      const heard = button.dataset.action === "play-heard";
      const on = state.playing && heard === (state.kbTarget === "heard");
      const label = on ? "Playing…" : "Play";
      const word = button.querySelector(".theory-play-word");
      if (word) word.textContent = label;
      else button.textContent = label;
      button.setAttribute("aria-pressed", on ? "true" : "false");
      if (button.dataset.action === "play") button.setAttribute("aria-label", on ? "Playing" : "Play this example");
    });
  }

  function updateHeader(label, index, total) {
    if (!countEl || !meterEl) return;
    countEl.textContent = label;
    const progress = total ? Math.min(1, index / total) : 0;
    meterEl.style.width = `${Math.round(progress * 100)}%`;
    if (meterEl.parentElement) {
      meterEl.parentElement.setAttribute("aria-valuemax", String(total || 0));
      meterEl.parentElement.setAttribute("aria-valuenow", String(Math.min(index, total || 0)));
    }
  }

  function sessionLabel(session) {
    const total = session && session.queue ? session.queue.length : 0;
    const index = session ? Math.min(session.index, total) : 0;
    const done = !session || total === 0 || index >= total;
    if (!state.loaded) return { label: "Loading", index: 0, total: 0 };
    if (!total) return { label: "0 cards", index: 0, total: 0 };
    if (done) return { label: `${total} cards`, index: total, total };
    return { label: `${index + 1} of ${total}`, index, total };
  }

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  }

  function renderMessage(title, copy, action) {
    stage.replaceChildren();
    const block = element("div", "theory-cards-done");
    const heading = element("h3", "", title);
    heading.id = "theoryCardsMessage";
    block.appendChild(heading);
    block.appendChild(element("p", "", copy));
    if (action) block.appendChild(action);
    stage.appendChild(block);
  }

  function proButton(label) {
    const button = element("button", "btn-primary theory-cards-more", label || "See Pro");
    button.type = "button";
    button.dataset.action = "upgrade";
    return button;
  }

  function renderDone(session) {
    if (!state.product.usage.finishedSet) {
      state.product = productApi.markFinishedSet(state.product);
      writeProduct();
    }
    const extra = model.buildQueue({
      cards: state.cards,
      records: state.srs.records,
      category: state.srs.category,
      today: today(),
      sessionSize: model.MORE_SIZE,
      excludeIds: new Set(session.queue)
    });
    if (extra.queue.length && productApi.canExtendSession(state.product)) {
      const more = element("button", "btn-primary theory-cards-more");
      more.type = "button";
      more.dataset.action = "more";
      more.textContent = "A few more";
      renderMessage("That's the set.", "Nice and short. More will be here when you want them.", more);
      return;
    }
    if (extra.queue.length && !productApi.isPro(state.product)) {
      renderMessage(
        "That's today's set.",
        "Eight cards is a full sitting. Another topic today is optional.",
        proButton("See Pro")
      );
      return;
    }
    renderMessage("That's today's set.", "The next cards will be here tomorrow.");
  }

  function renderLimit() {
    const back = element("button", "theory-cards-text-btn", "Back to today's topic");
    back.type = "button";
    back.dataset.action = "resume-category";
    const wrap = element("div", "theory-cards-actions");
    wrap.append(proButton("See Pro"), back);
    renderMessage(
      "Today's set is already open.",
      "Another topic today is a Pro extra. Tomorrow's set is still free.",
      wrap
    );
  }

  function cardSentences(text) {
    return String(text || "").replace(/\s+/g, " ").trim().split(/(?<=[.!?])\s+/).filter(Boolean);
  }

  function colonParts(sentence) {
    const at = sentence.indexOf(": ");
    if (at === -1) return [sentence];
    return [sentence.slice(0, at + 1), sentence.slice(at + 2)];
  }

  function answerLines(text) {
    const parts = cardSentences(text);
    if (!parts.length) return [];
    const two = parts.slice(0, 2).join(" ");
    const chosen = parts.length === 1 || two.length <= 120 ? parts.slice(0, 2) : [parts[0]];
    return chosen.flatMap(colonParts);
  }

  function whyPresentation(text) {
    const parts = cardSentences(text);
    const full = parts.join(" ");
    if (!full) return { lines: [], more: false, full: "" };
    if (parts.length === 1 && full.length <= 100) return { lines: colonParts(parts[0]), more: false, full };
    return { lines: [], more: true, full };
  }

  function cutsFor(text, token, keepOnLeft) {
    const cuts = [];
    let from = 0;
    while (from < text.length) {
      const at = text.indexOf(token, from);
      if (at === -1) break;
      const leftEnd = keepOnLeft ? at + token.length : at;
      const rightStart = keepOnLeft ? at + token.length : at + 1;
      const left = text.slice(0, leftEnd).trim();
      const right = text.slice(rightStart).trim();
      if (left && right && left !== text && right !== text) cuts.push({ left, right });
      from = at + token.length;
    }
    return cuts;
  }

  function breakToWidth(text, widthOf, maxWidth) {
    const clean = String(text || "").replace(/\s+/g, " ").trim();
    if (!clean) return [];
    if (widthOf(clean) <= maxWidth) return [clean];
    const groups = [
      cutsFor(clean, ": ", true),
      cutsFor(clean, ", ", true),
      cutsFor(clean, " (", false),
      cutsFor(clean, " + ", false)
    ];
    for (let g = 0; g < groups.length; g += 1) {
      const group = groups[g];
      let chosen = null;
      for (let i = group.length - 1; i >= 0; i -= 1) {
        if (widthOf(group[i].left) <= maxWidth) {
          chosen = group[i];
          break;
        }
      }
      if (!chosen) continue;
      return breakToWidth(chosen.left, widthOf, maxWidth).concat(breakToWidth(chosen.right, widthOf, maxWidth));
    }
    const bottomAt = clean.indexOf(" bottom");
    if (bottomAt > 0) {
      const left = clean.slice(0, bottomAt + " bottom".length).trim();
      const right = clean.slice(bottomAt + " bottom".length).trim();
      if (left && right) return breakToWidth(left, widthOf, maxWidth).concat(breakToWidth(right, widthOf, maxWidth));
    }
    let splitAt = -1;
    for (let i = clean.length - 1; i > 0; i -= 1) {
      if (clean[i] !== " ") continue;
      if (widthOf(clean.slice(0, i).trim()) <= maxWidth) {
        splitAt = i;
        break;
      }
    }
    if (splitAt > 0) {
      return [clean.slice(0, splitAt).trim()].concat(breakToWidth(clean.slice(splitAt).trim(), widthOf, maxWidth));
    }
    return [clean];
  }

  function appendWrappedLines(parent, className, lines) {
    if (!lines.length) return;
    const block = element("p", className);
    lines.forEach((line) => {
      const row = element("span", "theory-answer-line", line);
      row.dataset.source = line;
      block.appendChild(row);
    });
    parent.appendChild(block);
  }

  function fitCardLines(root) {
    if (!root) return;
    const sample = document.createElement("span");
    sample.setAttribute("aria-hidden", "true");
    sample.style.position = "absolute";
    sample.style.visibility = "hidden";
    sample.style.whiteSpace = "nowrap";
    sample.style.pointerEvents = "none";
    root.appendChild(sample);
    root.querySelectorAll(".theory-answer-line").forEach((row) => {
      const full = row.dataset.source || row.textContent;
      const style = window.getComputedStyle(row);
      sample.style.font = style.font;
      sample.style.letterSpacing = style.letterSpacing;
      const box = row.closest(".theory-face-hit") || row.parentElement;
      const max = box ? box.clientWidth : 0;
      if (!max) return;
      const lines = breakToWidth(full, (text) => {
        sample.textContent = text;
        return sample.getBoundingClientRect().width;
      }, Math.max(0, max - 2));
      row.replaceChildren();
      lines.forEach((line, index) => {
        if (index) row.appendChild(document.createElement("br"));
        row.appendChild(document.createTextNode(line));
      });
    });
    sample.remove();
  }

  function cardMark() {
    const wrap = element("span", "theory-mark");
    const roundel = document.createElement("img");
    roundel.className = "theory-mark-roundel";
    roundel.src = "./assets/baby-steps-roundel.png?v=20261204logo";
    roundel.alt = "Baby Steps";
    roundel.draggable = false;
    const word = document.createElement("img");
    word.className = "theory-mark-word";
    word.src = "./assets/baby-steps-wordmark.png?v=20261204logo";
    word.alt = "";
    word.setAttribute("aria-hidden", "true");
    word.draggable = false;
    wrap.append(roundel, word);
    return wrap;
  }

  function playControl() {
    const play = document.createElement("button");
    play.type = "button";
    play.className = "theory-card-play";
    play.dataset.action = "play";
    play.setAttribute("aria-label", "Play this example");
    const icon = element("span", "theory-play-icon");
    icon.setAttribute("aria-hidden", "true");
    play.append(icon, element("span", "theory-play-word", "Play"));
    return play;
  }

  function appendAudioControls(parent, card, spec) {
    const diagram = card && card.audio ? model.keyboardDiagram(card.audio, `${card.front || ""} ${card.back || ""}`) : null;
    if (diagram) parent.appendChild(renderKeyboard(diagram, "card"));
    if (spec) {
      parent.appendChild(playControl());
    } else if (!diagram) {
      parent.appendChild(element("p", "theory-card-caption", "No audio on this card."));
    }
    paintPlayButton();
    return diagram;
  }

  function appendHeardLine(parent, card, progression) {
    if (progression) return;
    const example = card && card.id ? model.heardExample(card) : null;
    if (!example) return;
    const heard = element("div", "theory-heard");
    const line = element("button", "theory-heard-line", example.line);
    line.type = "button";
    line.dataset.action = "heard";
    line.setAttribute("aria-expanded", state.heardOpen ? "true" : "false");
    heard.appendChild(line);
    if (state.heardOpen && example.audio) {
      const heardDiagram = model.keyboardDiagram(example.audio, example.line);
      if (heardDiagram) heard.appendChild(renderKeyboard(heardDiagram, "heard"));
      const sample = element("button", "theory-cards-text-btn", "Play");
      sample.type = "button";
      sample.dataset.action = "play-heard";
      sample.setAttribute("aria-label", example.line);
      heard.appendChild(sample);
    }
    parent.appendChild(heard);
  }

  function markStudying(on) {
    if (layoutEl) layoutEl.classList.toggle("is-studying", Boolean(on));
  }

  function settleFlip(flipper, flipped) {
    const reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!state.animateFlip || reduce) {
      flipper.classList.toggle("is-flipped", flipped);
      state.animateFlip = false;
      return;
    }
    state.animateFlip = false;
    if (flipped) {
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => flipper.classList.add("is-flipped"));
      });
      return;
    }
    flipper.classList.add("is-flipped");
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => flipper.classList.remove("is-flipped"));
    });
  }

  function renderStudyCard(options) {
    markStudying(true);
    const cardId = options.id || "";
    if (state.studyId !== cardId) {
      state.studyId = cardId;
      state.whyOpen = false;
      state.heardOpen = false;
    }
    stage.replaceChildren();
    const flipped = state.face === "back";
    const topic = model.topicOf(options.card);
    const topicLabel = options.topic || (topic ? topic.title : (options.card && options.card.category) || "");
    const stack = element("div", "theory-stack");
    const flipper = element("div", "theory-flipper");
    const front = document.createElement("button");
    front.type = "button";
    front.className = "theory-face is-front";
    front.dataset.action = "flip";
    front.setAttribute("aria-expanded", flipped ? "true" : "false");
    front.setAttribute("aria-label", "Show the answer");
    const frontBrand = element("div", "theory-face-brand");
    frontBrand.appendChild(cardMark());
    front.append(
      frontBrand,
      element("span", "theory-face-topic", topicLabel),
      element("span", "theory-face-question", options.card.front || ""),
      element("span", "theory-face-hint", "Tap to flip")
    );
    const back = element("div", "theory-face is-back");
    back.dataset.action = "flip";
    const backBrand = element("div", "theory-face-brand");
    backBrand.appendChild(cardMark());
    if (topicLabel) backBrand.appendChild(element("span", "theory-back-topic", topicLabel));
    back.appendChild(backBrand);
    const hit = element("div", "theory-face-hit");
    const diagram = appendAudioControls(hit, options.card, options.spec);
    appendWrappedLines(hit, "theory-card-answer", answerLines(options.card.back));
    const why = whyPresentation(options.card.why);
    if (why.lines.length) appendWrappedLines(hit, "theory-card-why", why.lines);
    if (why.more) {
      const toggle = element("button", "theory-why-toggle", "Why?");
      toggle.type = "button";
      toggle.dataset.action = "why";
      toggle.setAttribute("aria-expanded", state.whyOpen ? "true" : "false");
      hit.appendChild(toggle);
      if (state.whyOpen) hit.appendChild(element("p", "theory-card-why is-full", why.full));
    }
    appendHeardLine(hit, options.card, Boolean(diagram && diagram.changes.length > 1));
    back.appendChild(hit);
    if (options.grades) back.appendChild(options.grades);
    flipper.append(front, back);
    stack.appendChild(flipper);
    stage.appendChild(stack);
    fitCardLines(stack);
    settleFlip(flipper, flipped);
    if (state.focusCard) {
      state.focusCard = false;
      front.focus();
    }
  }

  function gradeRow() {
    const grades = element("div", "theory-card-grades");
    grades.setAttribute("role", "group");
    grades.setAttribute("aria-label", "How well did you know this?");
    [
      ["again", "Again", "See this again soon"],
      ["good", "Good", "Knew it"],
      ["easy", "Easy", "Knew it easily"]
    ].forEach(([grade, label, help]) => {
      const button = element("button", `theory-card-grade is-${grade}`, label);
      button.type = "button";
      button.dataset.grade = grade;
      button.setAttribute("aria-label", help);
      grades.appendChild(button);
    });
    return grades;
  }

  function renderCard(session, card) {
    const expanded = card.audio ? model.expandCardAudio(card.audio) : null;
    const spec = expanded && card.category !== "Keyboard" ? fitSpec(expanded) : expanded;
    renderStudyCard({
      id: card.id,
      card,
      spec,
      grades: gradeRow()
    });
  }

  function choiceButton(group, value, title, detail, selected) {
    const button = element("button", selected ? "theory-choice is-selected" : "theory-choice");
    button.type = "button";
    button.dataset.choiceGroup = group;
    button.dataset.choice = value;
    button.setAttribute("aria-pressed", selected ? "true" : "false");
    button.append(element("span", "theory-choice-title", title), element("span", "theory-choice-detail", detail));
    return button;
  }

  function renderOnboarding() {
    updateHeader(state.onboardStep === 1 ? "1 of 2" : "2 of 2", state.onboardStep, 2);
    stage.replaceChildren();
    const block = element("div", "theory-cards-done theory-onboard");
    block.appendChild(element("h3", "", state.onboardStep === 1 ? "Where are you with the piano?" : "Where should today's cards start?"));
    block.appendChild(element(
      "p",
      "",
      state.onboardStep === 1
        ? "Pick the closest fit. You can study either way."
        : "Eight cards. The topic you pick comes first."
    ));
    const group = element("div", "theory-choice-grid");
    group.setAttribute("role", "group");
    group.setAttribute("aria-label", state.onboardStep === 1 ? "Level" : "Goal");
    const pairs = state.onboardStep === 1 ? LEVEL_COPY : GOAL_COPY;
    const selected = state.onboardStep === 1 ? state.onboardLevel : state.onboardGoal;
    Object.entries(pairs).forEach(([value, copy]) => {
      group.appendChild(choiceButton(state.onboardStep === 1 ? "level" : "goal", value, copy[0], copy[1], selected === value));
    });
    block.appendChild(group);
    const next = element("button", "btn-primary theory-cards-more", state.onboardStep === 1 ? "Continue" : "Start today's cards");
    next.type = "button";
    next.dataset.action = "onboard-next";
    next.disabled = state.onboardStep === 1 ? !state.onboardLevel : !state.onboardGoal;
    block.appendChild(next);
    stage.appendChild(block);
  }

  function renderSongList() {
    updateHeader(`${state.songs.length} songs`, 0, 0);
    stage.replaceChildren();
    const block = element("div", "theory-song-list");
    block.appendChild(element("h3", "", "Theory in real music"));
    block.appendChild(element(
      "p",
      "theory-card-why",
      "Optional, after the cards. A few chord patterns you can hear. No lyrics."
    ));
    if (!state.songsLoaded) {
      block.appendChild(element("p", "", "Loading the starter songs. You can paste chords now."));
    } else if (!state.songs.length) {
      block.appendChild(element("p", "", "The song list didn’t load. You can still paste chords below."));
    }
    const paste = document.createElement("form");
    paste.className = "theory-paste";
    paste.dataset.action = "paste-chords";
    const chartLabel = element("label", "theory-cards-filter");
    chartLabel.appendChild(element("span", "", "Chord chart"));
    const chartInput = document.createElement("textarea");
    chartInput.id = "theoryCardsChart";
    chartInput.rows = 2;
    chartInput.placeholder = "C G Am F";
    chartInput.setAttribute("aria-label", "Song name or chord chart");
    chartLabel.appendChild(chartInput);
    paste.appendChild(chartLabel);
    const pasteBtn = element("button", "btn-primary theory-cards-more", "Hear the chords");
    pasteBtn.type = "submit";
    paste.appendChild(pasteBtn);
    if (state.pasteNote) paste.appendChild(element("p", "theory-card-caption", state.pasteNote));
    block.appendChild(paste);
    if (!state.songs.length) {
      stage.appendChild(block);
      return;
    }
    const month = productApi.monthKey(today());
    state.songs.forEach((song) => {
      const gate = productApi.canOpenDecode(state.product, month, song.id);
      const button = element("button", "theory-song");
      button.type = "button";
      button.dataset.action = "open-song";
      button.dataset.songId = song.id;
      button.setAttribute("aria-label", `${song.title}, ${song.pattern}`);
      const title = element("span", "theory-song-title", song.title);
      const pattern = element("span", "theory-song-pattern", song.pattern);
      const blurb = element("span", "theory-song-blurb", song.blurb);
      const locked = productApi.shouldOfferPro(state.product) ? "Pro" : "Later";
      const meta = element("span", "theory-song-meta", gate.ok ? `${song.minutes} min` : locked);
      button.append(title, pattern, blurb, meta);
      block.appendChild(button);
    });
    const used = (state.product.usage.decodes[month] || []).length;
    if (!productApi.isPro(state.product)) {
      block.appendChild(element(
        "p",
        "theory-card-caption",
        `${Math.min(used, productApi.FREE_DECODES_PER_MONTH)} of ${productApi.FREE_DECODES_PER_MONTH} free decodes used this month.`
      ));
    }
    stage.appendChild(block);
  }

  function currentSong() {
    return state.songById.get(state.songId) || null;
  }

  function renderDecode() {
    const song = currentSong();
    if (!song) {
      state.view = "songs";
      renderSongList();
      return;
    }
    const cards = song.cards || [];
    const card = cards[state.decodeIndex];
    if (!card) {
      if (!state.product.usage.finishedDecode) {
        state.product = productApi.markFinishedDecode(state.product);
        writeProduct();
      }
      updateHeader(`${cards.length} cards`, cards.length, cards.length);
      const nextLabel = state.product.usage.finishedSet ? "Back to songs" : "Try today's cards";
      const nextAction = state.product.usage.finishedSet ? "songs" : "today";
      renderMessage("That's the decode.", "The same moves show up in the next song.", element("button", "btn-primary theory-cards-more", nextLabel));
      const back = stage.querySelector("button");
      if (back) {
        back.type = "button";
        back.dataset.action = nextAction;
      }
      return;
    }
    updateHeader(`${state.decodeIndex + 1} of ${cards.length}`, state.decodeIndex, cards.length);
    const spec = card.audio ? model.expandCardAudio(card.audio) : null;
    const row = element("div", "theory-card-grades");
    const prev = element("button", "theory-card-grade", "Back");
    prev.type = "button";
    prev.dataset.action = "decode-prev";
    prev.disabled = state.decodeIndex === 0;
    const next = element("button", "theory-card-grade", state.decodeIndex === cards.length - 1 ? "Finish" : "Next");
    next.type = "button";
    next.dataset.action = "decode-next";
    row.append(prev, next);
    renderStudyCard({
      id: `song:${song.id}:${state.decodeIndex}`,
      topic: song.title,
      card,
      spec,
      grades: row
    });
  }

  function renderUpgrade() {
    updateHeader(productApi.isPro(state.product) ? "Pro" : "Free", 0, 0);
    stage.replaceChildren();
    const block = element("div", "theory-upgrade");
    block.appendChild(element("h3", "", productApi.isPro(state.product) ? "Pro is on for this browser." : "When a short set isn’t enough."));
    block.appendChild(element(
      "p",
      "",
      "Unlimited daily sets. " + productApi.PRICE_MONTHLY + " a month, " + productApi.PRICE_YEARLY + " a year, or " + productApi.PRICE_LIFETIME + " once for the first " + productApi.FOUNDING_CAP + ". No trial."
    ));
    const plans = element("div", "theory-plan-grid");
    plans.appendChild(planCard("monthly", productApi.PRICE_MONTHLY, "per month", "Billed monthly"));
    plans.appendChild(planCard("yearly", productApi.PRICE_YEARLY, "per year", "Billed once a year"));
    plans.appendChild(planCard("lifetime", productApi.PRICE_LIFETIME, "once", "Founding · first " + productApi.FOUNDING_CAP));
    block.appendChild(plans);

    const checkoutReady = Boolean(state.billing && state.billing.checkout && !state.offline);
    if (!checkoutReady && !productApi.isPro(state.product)) {
      block.appendChild(element("p", "theory-card-why", state.offline
        ? "Checkout is opening soon. Your email stays on this device."
        : "Checkout is coming soon. Join the list and we’ll tell you when Pro opens."));
      const form = document.createElement("form");
      form.className = "theory-waitlist";
      form.dataset.action = "waitlist";
      const label = element("label", "theory-cards-filter");
      label.setAttribute("for", "theoryCardsWaitlistEmail");
      label.appendChild(element("span", "", "Email"));
      const input = document.createElement("input");
      input.id = "theoryCardsWaitlistEmail";
      input.name = "email";
      input.type = "email";
      input.required = true;
      input.autocomplete = "email";
      input.inputMode = "email";
      input.placeholder = "you@example.com";
      input.setAttribute("aria-label", "Email for the Pro waitlist");
      label.appendChild(input);
      form.appendChild(label);
      const submit = element("button", "btn-primary theory-cards-more", "Join the waitlist");
      submit.type = "submit";
      form.appendChild(submit);
      if (state.waitlistNote) form.appendChild(element("p", "theory-card-caption", state.waitlistNote));
      block.appendChild(form);
    }

    if (state.billing && state.billing.devPro && state.product.planSource !== "dev") {
      const dev = element("button", "theory-cards-text-btn", "Unlock Pro on this device");
      dev.type = "button";
      dev.dataset.action = "dev-pro";
      block.appendChild(dev);
    }
    if (state.product.planSource === "dev") {
      const lock = element("button", "theory-cards-text-btn", "Use the free plan on this device");
      lock.type = "button";
      lock.dataset.action = "dev-free";
      block.appendChild(lock);
    }
    const back = element("button", "theory-cards-text-btn", "Back to cards");
    back.type = "button";
    back.dataset.action = "today";
    block.appendChild(back);
    stage.appendChild(block);
  }

  function planCard(plan, price, period, detail) {
    const button = element("button", "theory-plan");
    button.type = "button";
    button.dataset.action = "checkout";
    button.dataset.plan = plan;
    button.disabled = productApi.isPro(state.product);
    const ready = Boolean(state.billing && state.billing.checkout && !state.offline && (plan !== "lifetime" || state.billing.lifetime));
    button.append(
      element("span", "theory-plan-price", price),
      element("span", "theory-plan-period", period),
      element("span", "theory-song-blurb", ready ? detail : "Coming soon")
    );
    button.setAttribute("aria-label", ready ? `Upgrade, ${price} ${period}` : `${price} ${period}, coming soon`);
    return button;
  }

  function syncTabs() {
    if (!tabsEl) return;
    const onboard = !state.product.profile;
    tabsEl.hidden = onboard;
    if (filterEl) filterEl.hidden = onboard || state.view !== "today";
    if (pathEl && (onboard || state.view !== "today")) pathEl.hidden = true;
    tabsEl.querySelectorAll("[data-tab]").forEach((tab) => {
      const on = tab.dataset.tab === state.view || (state.view === "decode" && tab.dataset.tab === "songs");
      tab.classList.toggle("is-selected", on);
      tab.setAttribute("aria-selected", on ? "true" : "false");
    });
  }

  function render() {
    if (!stage) return;
    markStudying(false);
    syncTabs();
    if (!state.product.profile) {
      renderOnboarding();
      return;
    }
    if (state.view === "upgrade") {
      renderUpgrade();
      return;
    }
    if (state.view === "songs" || (state.view === "decode" && !state.songsLoaded)) {
      if (state.view === "decode" && state.songsLoaded) {
        renderDecode();
        return;
      }
      renderSongList();
      return;
    }
    if (state.view === "decode") {
      renderDecode();
      return;
    }
    if (!state.loaded) {
      updateHeader("Loading", 0, 0);
      renderMessage("Loading today’s cards.", "One moment.");
      return;
    }
    if (state.error) {
      updateHeader("Cards", 0, 0);
      renderMessage("The card deck didn’t load.", "Refresh the page to try again.");
      return;
    }
    const opened = ensureSession();
    paintPath(opened.blocked ? null : opened.session);
    if (opened.blocked) {
      updateHeader("Today", 0, 0);
      renderLimit();
      return;
    }
    const counts = sessionLabel(opened.session);
    updateHeader(counts.label, counts.index, counts.total);
    const card = currentCard(opened.session);
    if (!opened.session.queue.length) {
      renderMessage(
        "Nothing is waiting today.",
        "This category is clear for now. Another one might still have a few."
      );
      return;
    }
    if (!card) {
      renderDone(opened.session);
      return;
    }
    renderCard(opened.session, card);
  }

  function onGrade(grade) {
    const opened = ensureSession();
    const card = currentCard(opened.session);
    if (!card || opened.blocked) return;
    stop();
    const date = today();
    state.srs.records[card.id] = model.gradeRecord(state.srs.records[card.id], grade, date);
    const streak = model.nextStreak(state.srs.streak, state.srs.lastStudyDate, date);
    state.srs.streak = streak.streak;
    state.srs.lastStudyDate = streak.lastStudyDate;
    state.srs.sessions[state.srs.category] = model.advanceSession(opened.session, card.id, grade);
    state.product = productApi.claimSession(state.product, date, state.srs.category || "all");
    state.face = "front";
    state.focusCard = true;
    state.whyOpen = false;
    state.heardOpen = false;
    writeStorage();
    writeProduct();
    render();
  }

  function onMore() {
    if (!productApi.canExtendSession(state.product)) {
      state.view = "upgrade";
      render();
      return;
    }
    const opened = ensureSession();
    if (opened.blocked || !opened.session) return;
    const extra = model.buildQueue({
      cards: state.cards,
      records: state.srs.records,
      category: state.srs.category,
      today: today(),
      sessionSize: model.MORE_SIZE,
      excludeIds: new Set(opened.session.queue)
    });
    if (!extra.queue.length) return;
    opened.session.queue = opened.session.queue.concat(extra.queue);
    state.face = "front";
    writeStorage();
    render();
  }

  function onFlip() {
    state.face = state.face === "back" ? "front" : "back";
    state.animateFlip = true;
    render();
  }

  function onCategoryChange() {
    const next = categoryEl ? categoryEl.value : "all";
    if (next === state.srs.category) return;
    stop();
    state.srs.category = next || "all";
    state.face = "front";
    state.view = "today";
    writeStorage();
    render();
  }

  function onOnboardNext() {
    if (state.onboardStep === 1) {
      if (!state.onboardLevel) return;
      state.onboardStep = 2;
      render();
      return;
    }
    if (!state.onboardGoal || !state.onboardLevel) return;
    state.product.profile = { level: state.onboardLevel, goal: state.onboardGoal };
    state.product = productApi.normalizeProduct(state.product);
    writeProduct();
    state.view = "today";
    state.focusCard = true;
    render();
  }

  function paintPath(session) {
    if (!pathEl) return;
    const card = currentCard(session);
    const topic = card && model.topicOf(card);
    const label = topic ? topic.title : (card && card.category) || "";
    if (!label) {
      pathEl.hidden = true;
      pathEl.replaceChildren();
      return;
    }
    pathEl.hidden = false;
    pathEl.replaceChildren();
    pathEl.appendChild(element("p", "theory-path-label", label));
  }

  function onPaste(form) {
    const input = form.querySelector("textarea");
    const parsed = productApi.parseChordChart(input && input.value, state.songs);
    if (parsed.type === "song") {
      state.pasteNote = "";
      openSong(parsed.song.id);
      return;
    }
    if (parsed.type === "chart") {
      state.pasteNote = "";
      state.songById.set(parsed.song.id, parsed.song);
      openSong(parsed.song.id);
      return;
    }
    state.pasteNote = "Paste at least two chords, or a pattern name from the list. Lyrics are left out.";
    render();
  }

  function openSong(songId) {
    const month = productApi.monthKey(today());
    const gate = productApi.canOpenDecode(state.product, month, songId);
    if (!gate.ok) {
      if (!productApi.shouldOfferPro(state.product)) {
        state.view = "songs";
        state.pasteNote = "Three decodes are open this month. This one can wait.";
        render();
        return;
      }
      state.view = "upgrade";
      render();
      return;
    }
    if (!gate.already) {
      state.product = productApi.recordDecode(state.product, month, songId);
      writeProduct();
    }
    stop();
    state.songId = songId;
    state.decodeIndex = 0;
    state.face = "front";
    state.view = "decode";
    state.explain = "";
    state.explainSource = "";
    const song = currentSong();
    if (song && song.summary) state.explain = song.summary;
    render();
    void loadExplanation(song);
  }

  async function loadExplanation(song) {
    if (!song) return;
    try {
      const response = await fetch("/api/song-decode", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          songId: song.id,
          title: song.title,
          pattern: song.pattern,
          key: song.key,
          summary: song.summary
        })
      });
      if (!response.ok) return;
      const payload = await response.json();
      if (state.songId !== song.id || !payload || typeof payload.text !== "string" || !payload.text.trim()) return;
      state.explain = payload.text.trim();
      state.explainSource = payload.source || "";
      if (state.view === "decode" && state.decodeIndex === 0 && state.face === "front") render();
    } catch {
      // The written summary stays on the card.
    }
  }

  async function loadBilling() {
    try {
      const response = await fetch("/api/billing/status");
      if (!response.ok) {
        state.offline = true;
        state.billing = { checkout: false, devPro: false, lifetime: false };
        return;
      }
      state.offline = false;
      state.billing = await response.json();
      if (state.view === "upgrade") render();
    } catch {
      state.offline = true;
      state.billing = { checkout: false, devPro: false, lifetime: false };
    }
  }

  async function startCheckout(plan) {
    const lifetimeReady = plan !== "lifetime" || Boolean(state.billing && state.billing.lifetime);
    if (!state.billing || !state.billing.checkout || state.offline || !lifetimeReady) {
      state.view = "upgrade";
      render();
      const input = document.getElementById("theoryCardsWaitlistEmail");
      if (input) input.focus();
      return;
    }
    try {
      const response = await fetch("/api/billing/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan })
      });
      const payload = await response.json();
      if (payload && payload.url) {
        window.location.assign(payload.url);
        return;
      }
    } catch {
      // Stay on the upgrade screen.
    }
    state.waitlistNote = "Checkout didn’t open. You can join the waitlist instead.";
    if (state.billing) state.billing.checkout = false;
    render();
  }

  async function onWaitlist(form) {
    const input = form.querySelector("input[type='email']");
    const email = productApi.normalizeEmail(input && input.value);
    if (!email) {
      state.waitlistNote = "Enter an email address to join the list.";
      render();
      return;
    }
    try {
      window.localStorage.setItem("baby-steps-theory-cards-waitlist", email);
    } catch {
      // The server copy is the list that matters.
    }
    try {
      const response = await fetch("/api/waitlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, source: "cards-upgrade" })
      });
      if (!response.ok) {
        state.offline = response.status === 404 || response.status === 405;
        state.waitlistNote = state.offline
          ? "Checkout is opening soon. Your email stays on this device."
          : "That email didn’t join the list.";
        render();
        return;
      }
      state.waitlistNote = "You’re on the list. We’ll write when Pro opens.";
    } catch {
      state.offline = true;
      state.waitlistNote = "Checkout is opening soon. Your email stays on this device.";
    }
    render();
  }

  async function confirmCheckout() {
    const params = new URLSearchParams(window.location.search);
    if (params.get("devPro") === "1") {
      state.product = productApi.unlockDev(state.product);
      writeProduct();
    }
    const sessionId = params.get("session_id");
    if (params.get("checkout") !== "success" || !sessionId) return;
    try {
      const response = await fetch(`/api/billing/confirm?session_id=${encodeURIComponent(sessionId)}`);
      const payload = await response.json();
      if (payload && payload.pro) {
        state.product = productApi.unlockStripe(state.product, sessionId);
        writeProduct();
        state.view = "upgrade";
      }
    } catch {
      // A failed confirm leaves the free plan in place.
    }
  }

  function ensureShell() {
    if (!panel || stage) return;
    panel.replaceChildren();
    const layout = element("div", "theory-cards-layout");
    layoutEl = layout;
    const head = element("div", "theory-cards-head");
    const lab = element("button", "theory-cards-lab", "Back");
    lab.type = "button";
    lab.dataset.action = "lab";
    lab.setAttribute("aria-label", "Back to the piano lab");
    head.appendChild(lab);
    const titles = element("div", "theory-cards-titles");
    titles.appendChild(element("h2", "", "Theory Cards"));
    head.appendChild(titles);
    const stats = element("div", "theory-cards-stats");
    countEl = element("span", "theory-cards-count", "Loading");
    countEl.setAttribute("aria-live", "polite");
    stats.appendChild(countEl);
    head.appendChild(stats);
    layout.appendChild(head);

    const meter = element("div", "theory-cards-meter");
    meter.setAttribute("role", "progressbar");
    meter.setAttribute("aria-label", "Cards finished in this set");
    meter.setAttribute("aria-valuemin", "0");
    meterEl = element("span", "");
    meter.appendChild(meterEl);
    layout.appendChild(meter);

    tabsEl = element("div", "theory-cards-tabs");
    tabsEl.setAttribute("role", "tablist");
    tabsEl.setAttribute("aria-label", "Theory Cards");
    [
      ["today", "Today"],
      ["songs", "In music"],
      ["upgrade", "Pro"]
    ].forEach(([id, label]) => {
      const tab = element("button", "theory-cards-tab", label);
      tab.type = "button";
      tab.dataset.tab = id;
      tab.setAttribute("role", "tab");
      tab.setAttribute("aria-selected", "false");
      if (id === "songs") tab.setAttribute("aria-label", "Theory in real music");
      tabsEl.appendChild(tab);
    });
    layout.appendChild(tabsEl);

    filterEl = element("label", "theory-cards-filter");
    filterEl.appendChild(element("span", "", "Topic"));
    categoryEl = document.createElement("select");
    categoryEl.id = "theoryCardsCategory";
    categoryEl.setAttribute("aria-label", "Topic");
    categoryEl.addEventListener("change", onCategoryChange);
    filterEl.appendChild(categoryEl);
    layout.appendChild(filterEl);

    pathEl = element("div", "theory-path");
    pathEl.hidden = true;
    layout.appendChild(pathEl);

    stage = element("div", "theory-cards-stage");
    layout.appendChild(stage);
    panel.appendChild(layout);

    panel.addEventListener("click", (event) => {
      const choice = event.target.closest("[data-choice]");
      if (choice && panel.contains(choice)) {
        if (choice.dataset.choiceGroup === "level") state.onboardLevel = choice.dataset.choice;
        if (choice.dataset.choiceGroup === "goal") state.onboardGoal = choice.dataset.choice;
        render();
        return;
      }
      const gradeButton = event.target.closest("[data-grade]");
      if (gradeButton && panel.contains(gradeButton)) {
        onGrade(gradeButton.dataset.grade);
        return;
      }
      const tab = event.target.closest("[data-tab]");
      if (tab && panel.contains(tab)) {
        stop();
        state.face = "front";
        state.view = tab.dataset.tab;
        render();
        return;
      }
      const action = event.target.closest("[data-action]");
      if (!action || !panel.contains(action)) return;
      const name = action.dataset.action;
      if (name === "play-heard") {
        const card = currentCard(ensureSession().session);
        const example = card && model.heardExample(card);
        state.kbTarget = "heard";
        if (example && example.audio) void playCard({ category: "Song", audio: example.audio });
      } else if (name === "play") {
        state.kbTarget = "card";
        const song = state.view === "decode" ? currentSong() : null;
        const card = song ? song.cards[state.decodeIndex] : currentCard(ensureSession().session);
        void playCard(card);
      } else if (name === "flip") onFlip();
      else if (name === "why") {
        state.whyOpen = !state.whyOpen;
        render();
      } else if (name === "heard") {
        state.heardOpen = !state.heardOpen;
        render();
      }
      else if (name === "more") onMore();
      else if (name === "upgrade") {
        stop();
        state.view = "upgrade";
        render();
      } else if (name === "today") {
        stop();
        state.view = "today";
        render();
      } else if (name === "songs") {
        stop();
        state.view = "songs";
        render();
      } else if (name === "onboard-next") onOnboardNext();
      else if (name === "open-song") openSong(action.dataset.songId);
      else if (name === "decode-next") {
        const song = currentSong();
        if (!song) return;
        stop();
        state.decodeIndex += 1;
        state.face = "front";
        render();
      } else if (name === "decode-prev") {
        stop();
        state.face = "front";
        state.decodeIndex = Math.max(0, state.decodeIndex - 1);
        render();
      } else if (name === "resume-category") {
        state.srs.category = state.product.usage.sessionCategory || "all";
        if (categoryEl) categoryEl.value = state.srs.category;
        writeStorage();
        state.view = "today";
        render();
      } else if (name === "lab") {
        stop();
        document.title = "Baby Steps Piano Lab";
        if (typeof setMode === "function") setMode("compose");
      } else if (name === "checkout") void startCheckout(action.dataset.plan);
      else if (name === "dev-pro") {
        state.product = productApi.unlockDev(state.product);
        writeProduct();
        render();
      } else if (name === "dev-free") {
        state.product = productApi.lockFree(state.product);
        writeProduct();
        render();
      }
    });

    panel.addEventListener("submit", (event) => {
      const waitlist = event.target.closest("form[data-action='waitlist']");
      const paste = event.target.closest("form[data-action='paste-chords']");
      if ((!waitlist && !paste) || !panel.contains(event.target)) return;
      event.preventDefault();
      if (waitlist) void onWaitlist(waitlist);
      else onPaste(paste);
    });
  }

  function fillCategories() {
    if (!categoryEl) return;
    const topics = model.TOPICS || [];
    const values = new Set(["all"]);
    categoryEl.replaceChildren();
    const all = document.createElement("option");
    all.value = "all";
    all.textContent = "All topics";
    categoryEl.appendChild(all);
    topics.forEach((topic) => {
      const option = document.createElement("option");
      option.value = "topic:" + topic.id;
      option.textContent = topic.level + ". " + topic.title;
      values.add(option.value);
      categoryEl.appendChild(option);
    });
    if (state.srs.category && state.srs.category !== "all" && !values.has(state.srs.category)) {
      const extra = document.createElement("option");
      extra.value = state.srs.category;
      extra.textContent = state.srs.category;
      categoryEl.appendChild(extra);
      values.add(state.srs.category);
    }
    if (!values.has(state.srs.category)) state.srs.category = "all";
    categoryEl.value = state.srs.category || "all";
  }

  async function loadDeck() {
    try {
      const response = await fetch("./data/theory-cards.json?v=1", { cache: "no-store" });
      if (!response.ok) throw new Error(`Deck ${response.status}`);
      const deck = await response.json();
      const cards = Array.isArray(deck && deck.cards) ? deck.cards : [];
      if (!cards.length) throw new Error("Deck was empty");
      state.deck = deck;
      state.cards = cards;
      state.byId = new Map(cards.map((card) => [card.id, card]));
      state.loaded = true;
      state.error = "";
      fillCategories();
      if (document.body.dataset.activeMode === "cards") render();
    } catch {
      state.loaded = true;
      state.error = "load";
      if (document.body.dataset.activeMode === "cards") render();
    }
  }

  async function loadSongs() {
    try {
      const response = await fetch("./data/song-decodes.json?v=1", { cache: "no-store" });
      if (!response.ok) throw new Error(`Songs ${response.status}`);
      const payload = await response.json();
      const songs = Array.isArray(payload && payload.songs) ? payload.songs : [];
      state.songs = songs;
      state.songById = new Map(songs.map((song) => [song.id, song]));
      state.songsLoaded = true;
      if (document.body.dataset.activeMode === "cards" && (state.view === "songs" || state.view === "decode")) render();
    } catch {
      state.songs = [];
      state.songsLoaded = true;
      if (document.body.dataset.activeMode === "cards" && state.view === "songs") render();
    }
  }

  function show() {
    ensureShell();
    document.title = "Theory Cards";
    render();
  }

  function init() {
    panel = document.getElementById("theoryCardsPanel");
    if (!panel) return;
    state.srs = readStorage();
    state.product = readProduct();
    ensureShell();
    void loadDeck();
    void loadSongs();
    void loadBilling();
    void confirmCheckout().then(() => {
      const params = new URLSearchParams(window.location.search);
      if ((params.get("mode") === "cards" || params.get("checkout") === "success") && typeof setMode === "function") {
        setMode("cards");
      } else if (document.body.dataset.activeMode === "cards") {
        render();
      }
    });
  }

  window.BabyStepsTheoryCards = { show, stop };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
