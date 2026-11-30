/* Theory Cards product state: onboarding, free plan, and Pro.
   Pure helpers. No DOM, no network, no timers.
   Stored separately from baby-steps-theory-cards-v1. */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }
  root.TheoryCardsProduct = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const STORAGE_KEY = "baby-steps-theory-cards-product-v1";
  const FREE_SESSIONS_PER_DAY = 1;
  const FREE_DECODES_PER_MONTH = 3;
  const PRICE_MONTHLY = "$4.99";
  const PRICE_YEARLY = "$39";
  const PRICE_LIFETIME = "$59";
  const FOUNDING_CAP = 200;
  const LEVELS = ["beginner", "returning", "intermediate"];
  const GOALS = ["intervals", "triads", "scales", "keys", "functions", "songs", "chords", "reading"];

  function emptyProduct() {
    return {
      version: 1,
      profile: null,
      plan: "free",
      planSource: "",
      stripeSessionId: "",
      usage: {
        sessionDate: "",
        sessionCategory: "",
        decodes: {},
        heardWelcome: false,
        finishedSet: false,
        finishedDecode: false
      }
    };
  }

  function monthKey(isoDate) {
    const value = String(isoDate || "");
    return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value.slice(0, 7) : "";
  }

  function isPro(product) {
    return Boolean(product && product.plan === "pro");
  }

  function normalizeProduct(raw) {
    const base = emptyProduct();
    if (!raw || typeof raw !== "object") return base;
    const level = raw.profile && LEVELS.includes(raw.profile.level) ? raw.profile.level : "";
    const goal = raw.profile && GOALS.includes(raw.profile.goal) ? raw.profile.goal : "";
    const decodes = {};
    const source = raw.usage && raw.usage.decodes;
    if (source && typeof source === "object") {
      Object.entries(source).forEach(([month, ids]) => {
        if (!/^\d{4}-\d{2}$/.test(month) || !Array.isArray(ids)) return;
        const clean = [];
        ids.forEach((id) => {
          if (typeof id === "string" && id && !clean.includes(id)) clean.push(id);
        });
        if (clean.length) decodes[month] = clean.slice(0, 40);
      });
    }
    const plan = raw.plan === "pro" ? "pro" : "free";
    return {
      version: 1,
      profile: level && goal ? { level, goal } : null,
      plan,
      planSource: plan === "pro" && (raw.planSource === "dev" || raw.planSource === "stripe") ? raw.planSource : "",
      stripeSessionId: typeof raw.stripeSessionId === "string" ? raw.stripeSessionId.slice(0, 120) : "",
      usage: {
        sessionDate: typeof raw.usage?.sessionDate === "string" ? raw.usage.sessionDate : "",
        sessionCategory: typeof raw.usage?.sessionCategory === "string" ? raw.usage.sessionCategory : "",
        decodes,
        heardWelcome: Boolean(raw.usage && raw.usage.heardWelcome),
        finishedSet: Boolean(raw.usage && raw.usage.finishedSet),
        finishedDecode: Boolean(raw.usage && raw.usage.finishedDecode)
      }
    };
  }

  function canOpenSession(product, today, category, hasTodaySession) {
    if (isPro(product)) return { ok: true, resume: Boolean(hasTodaySession) };
    const usage = product && product.usage ? product.usage : {};
    if (usage.sessionDate === today) {
      if (usage.sessionCategory === category) return { ok: true, resume: Boolean(hasTodaySession) };
      return { ok: false, resume: false };
    }
    return { ok: true, resume: Boolean(hasTodaySession) };
  }

  function claimSession(product, today, category) {
    const next = normalizeProduct(product);
    if (isPro(next)) return next;
    if (next.usage.sessionDate === today) return next;
    next.usage.sessionDate = today;
    next.usage.sessionCategory = category || "all";
    return next;
  }

  function canExtendSession(product) {
    return isPro(product);
  }

  function canOpenDecode(product, month, songId) {
    if (!songId) return { ok: false, already: false, remaining: 0 };
    if (isPro(product)) return { ok: true, already: false, remaining: FREE_DECODES_PER_MONTH };
    const list = product && product.usage && product.usage.decodes && product.usage.decodes[month];
    const ids = Array.isArray(list) ? list : [];
    if (ids.includes(songId)) {
      return { ok: true, already: true, remaining: Math.max(0, FREE_DECODES_PER_MONTH - ids.length) };
    }
    const remaining = Math.max(0, FREE_DECODES_PER_MONTH - ids.length);
    return { ok: remaining > 0, already: false, remaining };
  }

  function recordDecode(product, month, songId) {
    const next = normalizeProduct(product);
    if (!month || !songId || isPro(next)) return next;
    const list = Array.isArray(next.usage.decodes[month]) ? next.usage.decodes[month].slice() : [];
    if (!list.includes(songId)) list.push(songId);
    next.usage.decodes[month] = list;
    return next;
  }

  function unlockDev(product) {
    const next = normalizeProduct(product);
    next.plan = "pro";
    next.planSource = "dev";
    return next;
  }

  function unlockStripe(product, sessionId) {
    const next = normalizeProduct(product);
    next.plan = "pro";
    next.planSource = "stripe";
    next.stripeSessionId = String(sessionId || "").slice(0, 120);
    return next;
  }

  function lockFree(product) {
    const next = normalizeProduct(product);
    next.plan = "free";
    next.planSource = "";
    next.stripeSessionId = "";
    return next;
  }

  function normalizeEmail(value) {
    const email = String(value || "").trim().toLowerCase();
    if (!email || email.length > 200) return "";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return "";
    return email;
  }

  function shouldOfferPro(product) {
    if (isPro(product)) return false;
    const usage = product && product.usage ? product.usage : {};
    return Boolean(usage.finishedSet);
  }

  function markWelcome(product) {
    const next = normalizeProduct(product);
    next.usage.heardWelcome = true;
    return next;
  }

  function markFinishedSet(product) {
    const next = normalizeProduct(product);
    next.usage.finishedSet = true;
    return next;
  }

  function markFinishedDecode(product) {
    const next = normalizeProduct(product);
    next.usage.finishedDecode = true;
    return next;
  }

  const PITCH_CLASS = {
    c: 0, "c#": 1, db: 1, d: 2, "d#": 3, eb: 3, e: 4, f: 5,
    "f#": 6, gb: 6, g: 7, "g#": 8, ab: 8, a: 9, "a#": 10, bb: 10, b: 11
  };
  const PITCH_NAME = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];
  const SHAPES = {
    maj: [0, 4, 7],
    min: [0, 3, 7],
    dim: [0, 3, 6],
    aug: [0, 4, 8],
    "7": [0, 4, 7, 10],
    maj7: [0, 4, 7, 11],
    m7: [0, 3, 7, 10],
    m7b5: [0, 3, 6, 10],
    dim7: [0, 3, 6, 9]
  };
  const DEGREE_NAME = ["I", "♭II", "II", "♭III", "III", "IV", "♭V", "V", "♭VI", "VI", "♭VII", "VII"];
  const DIATONIC = { 0: "major", 2: "minor", 4: "minor", 5: "major", 7: "major", 9: "minor", 11: "dim" };

  function pitchClassOf(name) {
    const cleaned = String(name || "").trim().toLowerCase().replace(/♯/g, "#").replace(/♭/g, "b");
    return Object.prototype.hasOwnProperty.call(PITCH_CLASS, cleaned) ? PITCH_CLASS[cleaned] : null;
  }

  function qualityOf(raw) {
    const q = String(raw || "").replace(/[()]/g, "").replace(/♯/g, "#").replace(/♭/g, "b").replace(/Δ/g, "maj").replace(/°/g, "dim").replace(/ø/g, "m7b5");
    if (/^(maj7|ma7|major7)$/i.test(q) || q === "M7") return "maj7";
    if (/^(m7b5|min7b5|-7b5)$/i.test(q)) return "m7b5";
    if (/^(dim7|o7)$/i.test(q)) return "dim7";
    if (/^(m7|min7|-7)$/.test(q)) return "m7";
    if (/^(dim|o)$/i.test(q)) return "dim";
    if (/^(aug|\+)$/i.test(q)) return "aug";
    if (/^(7|dom7)$/i.test(q)) return "7";
    if (/^(m|min|-)$/.test(q)) return "min";
    if (q === "" || q === "M" || /^(maj|major)$/i.test(q)) return "maj";
    return "";
  }

  function familyOf(quality) {
    if (quality === "min" || quality === "m7") return "minor";
    if (quality === "dim" || quality === "dim7" || quality === "m7b5") return "dim";
    if (quality === "aug") return "aug";
    return "major";
  }

  function parseChordToken(token) {
    const head = String(token || "").trim().split("/")[0];
    const match = head.match(/^([A-G])([#b♯♭]?)(.*)$/);
    if (!match) return null;
    const pc = pitchClassOf(match[1] + match[2]);
    const quality = qualityOf(match[3]);
    if (pc === null || !quality || !SHAPES[quality]) return null;
    const symbol = match[1].toUpperCase() + match[2].replace("#", "♯").replace("b", "♭") + match[3];
    return { pc, quality, family: familyOf(quality), symbol, token: head };
  }

  function numeralFor(chord, keyPc) {
    const degree = (chord.pc - keyPc + 12) % 12;
    const minorish = chord.family === "minor" || chord.family === "dim";
    let name = DEGREE_NAME[degree];
    if (minorish) name = name.toLowerCase();
    if (chord.quality === "dim" || chord.quality === "dim7" || chord.quality === "m7b5") name += "°";
    if (chord.quality === "aug") name += "+";
    if (/7/.test(chord.quality)) name += "7";
    return name;
  }

  function detectKey(chords, hintPc) {
    if (Number.isFinite(hintPc)) return hintPc;
    let bestPc = chords[0].pc;
    let bestScore = -1;
    for (let pc = 0; pc < 12; pc += 1) {
      let score = 0;
      chords.forEach((chord, index) => {
        const degree = (chord.pc - pc + 12) % 12;
        const expected = DIATONIC[degree];
        if (!expected) return;
        score += 1;
        if (expected === chord.family || (expected === "major" && chord.quality === "7")) score += 2;
        if (index === 0 && degree === 0) score += 2;
        if (index === chords.length - 1 && degree === 0) score += 1;
      });
      if (score > bestScore) {
        bestScore = score;
        bestPc = pc;
      }
    }
    return bestPc;
  }

  function chordMidi(chord) {
    const span = SHAPES[chord.quality];
    let root = 60 + chord.pc;
    if (root + span[span.length - 1] > 84) root -= 12;
    return span.map((step) => root + step);
  }

  function whyFor(numeral) {
    const plain = numeral.replace(/7|°|\+/g, "");
    if (plain === "I" || plain === "i") return "Home. The other chords in the phrase lean on this one.";
    if (plain === "V" || plain === "v") return "This one leans forward. The ear wants home next.";
    if (plain === "vi" || plain === "VI") return "Same key, softer color.";
    if (plain === "IV" || plain === "iv") return "It shares a note with home, so the move feels easy.";
    if (plain === "ii" || plain === "II") return "A step away from home, and it points toward V.";
    return "This color belongs to the phrase.";
  }

  function chartSong(chords, keyPc, title) {
    const keyName = PITCH_NAME[keyPc];
    const numerals = chords.map((chord) => numeralFor(chord, keyPc));
    const pattern = numerals.join(" – ");
    const cards = chords.slice(0, 6).map((chord, index) => {
      const numeral = numerals[index];
      const names = chordMidi(chord).map((midi) => PITCH_NAME[midi % 12]).join(" ");
      return {
        id: "chart-" + index + "-" + chord.token.toLowerCase(),
        front: "What job does " + chord.symbol + " do here?",
        back: numeral + " · " + chord.symbol + ". " + names + ".",
        why: whyFor(numeral),
        category: "Song",
        audio: {
          type: "chord",
          play: "block",
          midi: chordMidi(chord),
          description: chord.symbol + ", held"
        }
      };
    });
    cards.push({
      id: "chart-all",
      front: "Hear the chords in order.",
      back: pattern + " in " + keyName + ".",
      why: "The order is the part you can carry to the next song.",
      category: "Song",
      audio: {
        type: "progression",
        bpm: 84,
        description: chords.map((chord) => chord.symbol).join(" "),
        events: chords.slice(0, 8).map((chord) => ({
          midi: chordMidi(chord),
          beats: 2,
          velocity: 96,
          gate: 0.9
        }))
      }
    });
    const id = "chart-" + chords.map((chord) => chord.token.toLowerCase()).join("-").replace(/[^a-z0-9-]+/g, "").slice(0, 48);
    return {
      id,
      title: title || "Your chords",
      pattern,
      key: keyName + " major",
      minutes: 4,
      blurb: "Chords you pasted. Nothing else is kept.",
      summary: "In " + keyName + ", this reads " + pattern + ".",
      cards
    };
  }

  function findBuiltInSong(songs, query) {
    const q = String(query || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
    if (!q || q.length < 3) return null;
    const list = Array.isArray(songs) ? songs : [];
    return list.find((song) => {
      const title = String(song.title || "").toLowerCase();
      const id = String(song.id || "").replace(/-/g, " ");
      const hay = title + " " + id;
      return title.includes(q) || (q.length > 4 && hay.includes(q)) || q.split(" ").filter((word) => word.length > 2).every((word) => hay.includes(word));
    }) || null;
  }

  function parseChordChart(text, songs) {
    const source = String(text || "").replace(/\r/g, "\n");
    let hint = null;
    let body = source;
    const keyLead = source.match(/^\s*(?:key(?:\s+of)?|in)\s+([A-G][#b♯♭]?)\b[:\s-]*/i);
    if (keyLead) {
      hint = pitchClassOf(keyLead[1]);
      body = source.slice(keyLead[0].length);
    }
    const tokens = body.split(/[\s,|/]+/).filter(Boolean);
    const chords = [];
    tokens.forEach((token) => {
      const chord = parseChordToken(token);
      if (chord) chords.push(chord);
    });
    if (chords.length >= 2) {
      return { type: "chart", song: chartSong(chords, detectKey(chords, hint), "") };
    }
    const match = findBuiltInSong(songs, source);
    if (match) return { type: "song", song: match };
    return { type: "empty", song: null };
  }

  function checkoutPlan(plan) {
    if (plan === "lifetime") return { mode: "payment", field: "lifetime" };
    if (plan === "yearly") return { mode: "subscription", field: "yearly" };
    return { mode: "subscription", field: "monthly" };
  }

  function checkoutConfigured(secret, monthly, yearly) {
    const key = String(secret || "").trim();
    const month = String(monthly || "").trim();
    const year = String(yearly || "").trim();
    if (!key && !month && !year) return { ok: false, reason: "missing" };
    if (!key || !month || !year) return { ok: false, reason: "incomplete" };
    if (key.startsWith("sk_live_") || key.startsWith("rk_live_")) return { ok: false, reason: "live-key-refused" };
    if (!key.startsWith("sk_test_")) return { ok: false, reason: "not-test-key" };
    if (key.includes("your_") || key.endsWith("...")) return { ok: false, reason: "placeholder" };
    if (!month.startsWith("price_") || !year.startsWith("price_")) return { ok: false, reason: "price" };
    return { ok: true, reason: "test" };
  }

  return {
    STORAGE_KEY,
    FREE_SESSIONS_PER_DAY,
    FREE_DECODES_PER_MONTH,
    PRICE_MONTHLY,
    PRICE_YEARLY,
    PRICE_LIFETIME,
    FOUNDING_CAP,
    LEVELS,
    GOALS,
    emptyProduct,
    monthKey,
    isPro,
    normalizeProduct,
    canOpenSession,
    claimSession,
    canExtendSession,
    canOpenDecode,
    recordDecode,
    unlockDev,
    unlockStripe,
    lockFree,
    normalizeEmail,
    shouldOfferPro,
    markWelcome,
    markFinishedSet,
    markFinishedDecode,
    parseChordChart,
    checkoutPlan,
    checkoutConfigured
  };
});
