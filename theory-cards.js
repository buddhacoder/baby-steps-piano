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
  let streakEl = null;
  let meterEl = null;
  let categoryEl = null;
  let filterEl = null;
  let tabsEl = null;
  let pathEl = null;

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
    const legend = element("p", "theory-kb-legend");
    diagram.legend.forEach((item) => {
      const chip = element("span", "theory-kb-legend-item");
      chip.appendChild(element("span", `theory-kb-swatch is-${item.role}`));
      chip.appendChild(document.createTextNode(item.label));
      legend.appendChild(chip);
    });
    root.appendChild(legend);
    return root;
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
      button.textContent = on ? "Playing…" : "Play";
      button.setAttribute("aria-pressed", on ? "true" : "false");
    });
  }

  function updateHeader(label, index, total) {
    if (!countEl || !streakEl || !meterEl) return;
    countEl.textContent = label;
    const progress = total ? Math.min(1, index / total) : 0;
    meterEl.style.width = `${Math.round(progress * 100)}%`;
    if (meterEl.parentElement) {
      meterEl.parentElement.setAttribute("aria-valuemax", String(total || 0));
      meterEl.parentElement.setAttribute("aria-valuenow", String(Math.min(index, total || 0)));
    }
    if (state.product.profile && state.srs.streak > 0 && state.view === "today") {
      streakEl.hidden = false;
      streakEl.textContent = state.srs.streak === 1 ? "1-day streak" : `${state.srs.streak}-day streak`;
    } else {
      streakEl.hidden = true;
      streakEl.textContent = "";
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

  function appendAudioControls(parent, card, spec) {
    const diagram = card && card.audio ? model.keyboardDiagram(card.audio, `${card.front || ""} ${card.back || ""}`) : null;
    if (diagram) parent.appendChild(renderKeyboard(diagram, "card"));
    if (spec) {
      const play = element("button", "btn-primary theory-card-play", "Play");
      play.type = "button";
      play.dataset.action = "play";
      play.setAttribute("aria-label", "Play this example");
      parent.appendChild(play);
      if (spec.description) parent.appendChild(element("p", "theory-card-caption", spec.description));
    } else if (!diagram) {
      parent.appendChild(element("p", "theory-card-caption", "No audio on this card."));
    }
    paintPlayButton();
  }

  function appendHeardExample(parent, card) {
    const example = card && card.id ? model.heardExample(card) : null;
    if (example) {
      const heard = element("div", "theory-heard");
      const line = element("p", "theory-heard-line");
      line.appendChild(document.createTextNode(example.line));
      if (example.audio) {
        const sample = element("button", "theory-cards-text-btn", "Play");
        sample.type = "button";
        sample.dataset.action = "play-heard";
        sample.setAttribute("aria-label", example.line);
        line.appendChild(sample);
      }
      heard.appendChild(line);
      if (example.audio) {
        const heardDiagram = model.keyboardDiagram(example.audio, example.line);
        if (heardDiagram) heard.appendChild(renderKeyboard(heardDiagram, "heard"));
      }
      parent.appendChild(heard);
    }
  }

  function renderCard(session, card) {
    stage.replaceChildren();
    const flipped = state.face === "back";
    const expanded = card.audio ? model.expandCardAudio(card.audio) : null;
    const spec = expanded && card.category !== "Keyboard" ? fitSpec(expanded) : expanded;
    const flip = document.createElement("button");
    flip.type = "button";
    flip.className = flipped ? "theory-card is-back" : "theory-card";
    flip.dataset.action = "flip";
    flip.setAttribute("aria-expanded", flipped ? "true" : "false");
    flip.setAttribute("aria-label", flipped ? "Show the prompt" : "Show the answer");

    const kicker = element("span", "theory-card-kicker");
    const chip = element("span", state.srs.records[card.id] ? "theory-card-chip" : "theory-card-chip is-new");
    chip.textContent = state.srs.records[card.id] ? "Review" : "New";
    const topic = model.topicOf(card);
    kicker.append(chip, document.createTextNode(topic ? topic.title : card.category));
    flip.appendChild(kicker);

    const body = element("span", "theory-card-body");
    if (!flipped) {
      body.appendChild(element("span", "theory-card-prompt", card.front));
      body.appendChild(element("span", "theory-card-hint", "Tap to flip"));
    } else {
      body.appendChild(element("span", "theory-card-prompt theory-card-answer", card.back));
      body.appendChild(element("span", "theory-card-why", card.why));
      body.appendChild(element("span", "theory-card-hint", "Tap to see the prompt"));
    }
    flip.appendChild(body);
    stage.appendChild(flip);

    if (!flipped) {
      if (state.focusCard) {
        state.focusCard = false;
        flip.focus();
      }
      return;
    }

    const controls = element("div", "theory-card-controls");
    appendAudioControls(controls, card, spec);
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
    controls.appendChild(grades);
    appendHeardExample(controls, card);
    stage.insertBefore(controls, flip);
    if (state.focusCard) {
      state.focusCard = false;
      flip.focus();
    }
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
    block.appendChild(element("p", "eyebrow", "About a minute"));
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
    stage.replaceChildren();
    if (state.explain && state.decodeIndex === 0 && state.face === "front") {
      const note = element("p", "theory-decode-note", state.explain);
      stage.appendChild(note);
    }
    const flipped = state.face === "back";
    const spec = card.audio ? model.expandCardAudio(card.audio) : null;
    const flip = document.createElement("button");
    flip.type = "button";
    flip.className = flipped ? "theory-card is-back" : "theory-card";
    flip.dataset.action = "flip";
    flip.setAttribute("aria-expanded", flipped ? "true" : "false");
    const kicker = element("span", "theory-card-kicker");
    kicker.append(element("span", "theory-card-chip", song.pattern), document.createTextNode(song.title));
    flip.appendChild(kicker);
    const body = element("span", "theory-card-body");
    if (!flipped) {
      body.appendChild(element("span", "theory-card-prompt", card.front));
      body.appendChild(element("span", "theory-card-hint", "Tap to flip"));
    } else {
      body.appendChild(element("span", "theory-card-prompt theory-card-answer", card.back));
      body.appendChild(element("span", "theory-card-why", card.why));
      body.appendChild(element("span", "theory-card-hint", "Tap to see the prompt"));
    }
    flip.appendChild(body);
    stage.appendChild(flip);
    if (!flipped) return;

    const controls = element("div", "theory-card-controls");
    appendAudioControls(controls, card, spec);
    const row = element("div", "theory-card-grades");
    const prev = element("button", "theory-card-grade", "Back");
    prev.type = "button";
    prev.dataset.action = "decode-prev";
    prev.disabled = state.decodeIndex === 0 && state.face === "front";
    const next = element("button", "theory-card-grade is-good", state.decodeIndex === cards.length - 1 ? "Finish" : "Next");
    next.type = "button";
    next.dataset.action = "decode-next";
    row.append(prev, next);
    controls.appendChild(row);
    stage.appendChild(controls);
  }

  function renderUpgrade() {
    updateHeader(productApi.isPro(state.product) ? "Pro" : "Free", 0, 0);
    stage.replaceChildren();
    const block = element("div", "theory-upgrade");
    block.appendChild(element("p", "eyebrow", "Pro"));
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
    paintPath(true);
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

  function paintPath(show) {
    if (!pathEl) return;
    if (!show || !state.cards.length) {
      pathEl.hidden = true;
      pathEl.replaceChildren();
      return;
    }
    const rows = model.topicMastery(state.cards, state.srs.records);
    const focus = model.focusTopic(state.product.profile && state.product.profile.goal);
    pathEl.hidden = false;
    pathEl.replaceChildren();
    const current = rows.find((row) => row.id === focus.id) || rows[0];
    pathEl.appendChild(element(
      "p",
      "theory-path-label",
      current ? "Level " + current.level + " · " + current.title + " · " + current.known + " of " + current.total + " known" : ""
    ));
    const meters = element("div", "theory-path-meters");
    meters.setAttribute("role", "img");
    meters.setAttribute("aria-label", "Mastery by topic");
    rows.forEach((row) => {
      const meter = element("span", row.id === focus.id ? "theory-path-meter is-current" : "theory-path-meter");
      meter.title = row.title + ": " + row.known + " of " + row.total;
      const fill = element("span", "theory-path-fill");
      fill.style.width = (row.total ? Math.round((row.known / row.total) * 100) : 0) + "%";
      meter.appendChild(fill);
      meters.appendChild(meter);
    });
    pathEl.appendChild(meters);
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
    const head = element("div", "theory-cards-head");
    const lab = element("button", "theory-cards-lab", "Piano Lab");
    lab.type = "button";
    lab.dataset.action = "lab";
    lab.setAttribute("aria-label", "Back to the piano lab");
    head.appendChild(lab);
    const titles = element("div", "");
    titles.appendChild(element("p", "eyebrow", "Today"));
    titles.appendChild(element("h2", "", "Theory Cards"));
    head.appendChild(titles);
    const stats = element("div", "theory-cards-stats");
    countEl = element("span", "theory-cards-count", "Loading");
    countEl.setAttribute("aria-live", "polite");
    streakEl = element("span", "theory-cards-streak");
    streakEl.hidden = true;
    stats.append(countEl, streakEl);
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
