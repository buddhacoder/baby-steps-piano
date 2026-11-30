/* Theory Cards mode.
   Playback is scheduled on the audio clock (Tone context timeouts, or one
   immediate pass of scheduleMidiChordAt with absolute start times).
   Wall-clock timers are only a fallback for key highlights. */
(function () {
  "use strict";

  const model = window.TheoryCardsModel;
  if (!model) return;

  const state = {
    deck: null,
    cards: [],
    byId: new Map(),
    srs: model.emptyState(),
    face: "front",
    playing: false,
    playToken: 0,
    toneTimers: null,
    wallTimers: [],
    silenceTimer: 0,
    focusCard: false,
    loaded: false,
    error: ""
  };

  let panel = null;
  let stage = null;
  let countEl = null;
  let streakEl = null;
  let meterEl = null;
  let categoryEl = null;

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

  function today() {
    return model.localDateString();
  }

  function categories() {
    const ordered = [];
    const seen = new Set();
    const meta = state.deck && state.deck.meta && state.deck.meta.categories;
    if (meta && typeof meta === "object") {
      Object.keys(meta).forEach((name) => {
        if (seen.has(name)) return;
        seen.add(name);
        ordered.push(name);
      });
    }
    state.cards.forEach((card) => {
      if (!card.category || seen.has(card.category)) return;
      seen.add(card.category);
      ordered.push(card.category);
    });
    return ordered;
  }

  function ensureSession() {
    const key = state.srs.category || "all";
    const date = today();
    const existing = state.srs.sessions[key];
    if (existing && existing.date === date && Array.isArray(existing.queue)) return existing;
    const built = model.buildQueue({
      cards: state.cards,
      records: state.srs.records,
      category: key,
      today: date,
      sessionSize: model.SESSION_SIZE
    });
    const session = {
      date,
      queue: built.queue,
      index: 0,
      requeues: {}
    };
    state.srs.sessions[key] = session;
    writeStorage();
    return session;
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

  function paintFrame(frame) {
    if (!frame.midi.length) {
      if (typeof clearKeyboardHighlights === "function") clearKeyboardHighlights();
      return;
    }
    if (typeof highlightKeyboard === "function") {
      highlightKeyboard(frame.midi, frame.durationMs, false);
    }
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
      state.playing = false;
      if (typeof clearKeyboardHighlights === "function") clearKeyboardHighlights();
      paintPlayButton();
    });
    if (ctx) state.toneTimers = { ctx, ids };
  }

  async function onPlay() {
    const card = currentCard(ensureSession());
    if (!card || !card.audio) return;
    const spec = model.expandCardAudio(card.audio);
    if (!spec) return;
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

  function onscreenCoverage(spec) {
    const notes = new Set();
    spec.events.forEach((event) => {
      event.midi.forEach((midi) => notes.add(midi));
    });
    let visible = 0;
    notes.forEach((midi) => {
      if (document.querySelector(`.piano-key[data-midi="${midi}"]`)) visible += 1;
    });
    return { total: notes.size, visible };
  }

  function paintPlayButton() {
    const button = panel && panel.querySelector("[data-action='play']");
    if (!button) return;
    button.textContent = state.playing ? "Playing…" : "Play";
    button.setAttribute("aria-pressed", state.playing ? "true" : "false");
  }

  function updateHeader(session) {
    if (!countEl || !streakEl || !meterEl) return;
    const total = session && session.queue ? session.queue.length : 0;
    const index = session ? Math.min(session.index, total) : 0;
    const done = !session || total === 0 || index >= total;
    if (!state.loaded) {
      countEl.textContent = "Loading";
    } else if (!total) {
      countEl.textContent = "0 cards";
    } else if (done) {
      countEl.textContent = `${total} cards`;
    } else {
      countEl.textContent = `${index + 1} of ${total}`;
    }
    const progress = total ? Math.min(1, index / total) : 0;
    meterEl.style.width = `${Math.round(progress * 100)}%`;
    if (meterEl.parentElement) {
      meterEl.parentElement.setAttribute("aria-valuemax", String(total));
      meterEl.parentElement.setAttribute("aria-valuenow", String(index));
    }
    if (state.srs.streak > 0) {
      streakEl.hidden = false;
      streakEl.textContent = state.srs.streak === 1 ? "1-day streak" : `${state.srs.streak}-day streak`;
    } else {
      streakEl.hidden = true;
      streakEl.textContent = "";
    }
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
    block.appendChild(element("h3", "", title));
    block.appendChild(element("p", "", copy));
    if (action) block.appendChild(action);
    stage.appendChild(block);
  }

  function renderDone(session) {
    const extra = model.buildQueue({
      cards: state.cards,
      records: state.srs.records,
      category: state.srs.category,
      today: today(),
      sessionSize: model.MORE_SIZE,
      excludeIds: new Set(session.queue)
    });
    const more = element("button", "btn-primary theory-cards-more");
    more.type = "button";
    more.dataset.action = "more";
    more.textContent = "A few more";
    if (extra.queue.length) {
      renderMessage("That's the set.", "Nice and short. More will be here when you want them.", more);
      return;
    }
    renderMessage("That's the set.", "Nothing else is waiting in this category today.");
  }

  function renderCard(session, card) {
    stage.replaceChildren();
    const flipped = state.face === "back";
    const spec = card.audio ? model.expandCardAudio(card.audio) : null;
    const flip = document.createElement("button");
    flip.type = "button";
    flip.className = flipped ? "theory-card is-back" : "theory-card";
    flip.dataset.action = "flip";
    flip.setAttribute("aria-expanded", flipped ? "true" : "false");

    const kicker = element("span", "theory-card-kicker");
    const chip = element("span", state.srs.records[card.id] ? "theory-card-chip" : "theory-card-chip is-new");
    chip.textContent = state.srs.records[card.id] ? "Review" : "New";
    kicker.append(chip, document.createTextNode(card.category));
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
    if (spec) {
      const play = element("button", "btn-primary theory-card-play");
      play.type = "button";
      play.dataset.action = "play";
      controls.appendChild(play);
      if (spec.description) {
        controls.appendChild(element("p", "theory-card-caption", spec.description));
      }
      const coverage = onscreenCoverage(spec);
      if (coverage.total > 0 && coverage.visible === 0) {
        controls.appendChild(element(
          "p",
          "theory-card-caption",
          "You'll hear it. This pitch sits outside the on-screen keyboard."
        ));
      }
    } else {
      controls.appendChild(element("p", "theory-card-caption", "No audio on this card."));
    }

    const grades = element("div", "theory-card-grades");
    [
      ["again", "Again"],
      ["good", "Good"],
      ["easy", "Easy"]
    ].forEach(([grade, label]) => {
      const button = element("button", `theory-card-grade is-${grade}`, label);
      button.type = "button";
      button.dataset.grade = grade;
      grades.appendChild(button);
    });
    controls.appendChild(grades);
    stage.appendChild(controls);
    paintPlayButton();
    if (state.focusCard) {
      state.focusCard = false;
      flip.focus();
    }
  }

  function render() {
    if (!stage) return;
    if (!state.loaded) {
      updateHeader(null);
      renderMessage("Loading today’s cards.", "One moment.");
      return;
    }
    if (state.error) {
      updateHeader(null);
      renderMessage("The card deck didn’t load.", "Refresh the page to try again.");
      return;
    }
    const session = ensureSession();
    updateHeader(session);
    const card = currentCard(session);
    if (!session.queue.length) {
      renderMessage(
        "Nothing is waiting today.",
        "This category is clear for now. Another one might still have a few."
      );
      return;
    }
    if (!card) {
      renderDone(session);
      return;
    }
    renderCard(session, card);
  }

  function onGrade(grade) {
    const session = ensureSession();
    const card = currentCard(session);
    if (!card) return;
    stop();
    const date = today();
    state.srs.records[card.id] = model.gradeRecord(state.srs.records[card.id], grade, date);
    const streak = model.nextStreak(state.srs.streak, state.srs.lastStudyDate, date);
    state.srs.streak = streak.streak;
    state.srs.lastStudyDate = streak.lastStudyDate;
    state.srs.sessions[state.srs.category] = model.advanceSession(session, card.id, grade);
    state.face = "front";
    state.focusCard = true;
    writeStorage();
    render();
  }

  function onMore() {
    const session = ensureSession();
    const extra = model.buildQueue({
      cards: state.cards,
      records: state.srs.records,
      category: state.srs.category,
      today: today(),
      sessionSize: model.MORE_SIZE,
      excludeIds: new Set(session.queue)
    });
    if (!extra.queue.length) return;
    session.queue = session.queue.concat(extra.queue);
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
    writeStorage();
    render();
  }

  function ensureShell() {
    if (!panel || stage) return;
    panel.replaceChildren();
    const layout = element("div", "theory-cards-layout");
    const head = element("div", "theory-cards-head");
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

    const filter = element("label", "theory-cards-filter");
    filter.appendChild(element("span", "", "Category"));
    categoryEl = document.createElement("select");
    categoryEl.id = "theoryCardsCategory";
    categoryEl.addEventListener("change", onCategoryChange);
    filter.appendChild(categoryEl);
    layout.appendChild(filter);

    stage = element("div", "theory-cards-stage");
    layout.appendChild(stage);
    panel.appendChild(layout);

    panel.addEventListener("click", (event) => {
      const gradeButton = event.target.closest("[data-grade]");
      if (gradeButton && panel.contains(gradeButton)) {
        onGrade(gradeButton.dataset.grade);
        return;
      }
      const action = event.target.closest("[data-action]");
      if (!action || !panel.contains(action)) return;
      if (action.dataset.action === "play") onPlay();
      else if (action.dataset.action === "flip") onFlip();
      else if (action.dataset.action === "more") onMore();
    });
  }

  function fillCategories() {
    if (!categoryEl) return;
    const names = categories();
    if (!names.includes(state.srs.category)) state.srs.category = "all";
    categoryEl.replaceChildren();
    const all = document.createElement("option");
    all.value = "all";
    all.textContent = "All categories";
    categoryEl.appendChild(all);
    names.forEach((name) => {
      const option = document.createElement("option");
      option.value = name;
      option.textContent = name;
      categoryEl.appendChild(option);
    });
    categoryEl.value = state.srs.category;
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

  function show() {
    ensureShell();
    render();
  }

  function init() {
    panel = document.getElementById("theoryCardsPanel");
    if (!panel) return;
    state.srs = readStorage();
    ensureShell();
    void loadDeck();
  }

  window.BabyStepsTheoryCards = { show, stop };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
