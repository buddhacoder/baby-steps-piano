/* Checks every theory card audio spec and the spaced-repetition helpers. */
const fs = require("fs");
const path = require("path");
const model = require("../theory-cards-model");

const deckPath = path.join(__dirname, "..", "data", "theory-cards.json");
const deck = JSON.parse(fs.readFileSync(deckPath, "utf8"));
const cards = deck.cards;

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

assert(Array.isArray(cards) && cards.length === 350, "expected 350 cards");
assert(deck.meta && deck.meta.card_count === 350, "meta card_count");

let audioCards = 0;
let textCards = 0;
cards.forEach((card) => {
  assert(card.id && card.front && card.back && card.why && card.category, `missing fields on ${card.id}`);
  if (!card.audio) {
    textCards += 1;
    assert(model.expandCardAudio(card.audio) === null, `${card.id} should not expand`);
    return;
  }
  audioCards += 1;
  const spec = model.expandCardAudio(card.audio);
  assert(spec && spec.events.length > 0, `${card.id} produced no notes`);
  assert(spec.durationSec > 0 && spec.durationSec < 20, `${card.id} duration ${spec.durationSec}`);
  let previous = -1;
  spec.events.forEach((event) => {
    assert(event.startSec >= previous - 0.0001, `${card.id} events out of order`);
    previous = event.startSec;
    assert(event.holdSec >= 0.03, `${card.id} hold too short`);
    assert(event.velocity > 0 && event.velocity <= 1, `${card.id} velocity`);
    assert(event.midi.length > 0, `${card.id} empty sounding event`);
    event.midi.forEach((midi) => {
      assert(Number.isInteger(midi) && midi >= 21 && midi <= 108, `${card.id} midi ${midi}`);
    });
  });
  const soundedUntil = spec.events.reduce((max, event) => Math.max(max, event.startSec + event.holdSec), 0);
  assert(Math.abs(spec.durationSec - Math.max(soundedUntil, spec.durationSec)) < 0.001, `${card.id} duration`);
  assert(Array.isArray(spec.frames) && spec.frames.length > 0, `${card.id} frames`);
});

assert(audioCards === 324, `expected 324 audio cards, got ${audioCards}`);
assert(textCards === 26, `expected 26 text cards, got ${textCards}`);

const byId = Object.fromEntries(cards.map((card) => [card.id, card]));

const lowKey = model.expandCardAudio(byId["key-a0"].audio);
assert(lowKey.events.length === 1 && lowKey.events[0].midi[0] === 21, "A0 should still be scheduled");

const rest = model.expandCardAudio(byId["rhy-quarter-rest"].audio);
assert(rest.events.length === 2, "quarter rest should keep both notes");
assert(rest.events[0].startSec === 0, "first note on the beat");
assert(Math.abs(rest.events[1].startSec - 2) < 0.0001, "note after a quarter rest at 60 BPM starts at 2s");

const unison = model.expandCardAudio(byId["int-perfect-unison"].audio);
assert(unison.events.length === 3, "unison is melodic then harmonic");
assert(unison.events[0].midi.length === 1 && unison.events[1].midi.length === 1, "melodic unison notes");
assert(unison.events[2].midi.length === 1 && unison.events[2].midi[0] === 60, "harmonic unison is one pitch");

const major = model.expandCardAudio(byId["chord-major"].audio);
assert(major.events.length === 4, "block then broken major triad");
assert(major.events[0].midi.join(",") === "60,64,67", "blocked triad keeps all notes together");
assert(major.events[1].midi.length === 1 && major.events[2].midi.length === 1 && major.events[3].midi.length === 1, "broken notes");

const tonic = model.expandCardAudio(byId["fn-tonic"].audio);
assert(tonic.events.length === 1 && tonic.events[0].midi.length === 4, "block chord is one event");

const whole = model.expandCardAudio(byId["rhy-whole-note"].audio);
assert(whole.events.length === 5, "click track plus whole note");
const starting = whole.events.filter((event) => event.startSec === 0);
assert(starting.length === 2, "layers start together");

const poly = model.expandCardAudio(byId["rhy-polyrhythm"].audio);
assert(poly.events.length > 8, "polyrhythm has both layers");
assert(poly.durationSec > 7 && poly.durationSec < 9, "polyrhythm stays near 8 seconds");

const today = "2026-11-30";
const again = model.gradeRecord(null, "again", today);
assert(again.due === "2026-12-01" && again.repetitions === 0 && again.interval === 1, "again is due tomorrow");
assert(again.ease >= 1.3, "ease floor");

const good = model.gradeRecord(null, "good", today);
assert(good.due === "2026-12-01" && good.repetitions === 1 && good.interval === 1, "first good is 1 day");
const secondGood = model.gradeRecord(good, "good", good.due);
assert(secondGood.interval === 6 && secondGood.repetitions === 2, "second good uses the 6 day step");

const easy = model.gradeRecord(null, "easy", today);
assert(easy.due === "2026-12-03" && easy.interval === 3, "first easy is 3 days");

const hardEase = model.gradeRecord({ ease: 1.3, interval: 4, repetitions: 3, lapses: 0, due: today }, "again", today);
assert(hardEase.ease === 1.3, "ease does not drop below 1.3");

const sampleCards = cards.slice(0, 12).map((card) => ({ id: card.id, category: card.category }));
const first = model.buildQueue({
  cards: sampleCards,
  records: {},
  category: "all",
  today,
  sessionSize: model.SESSION_SIZE
});
assert(first.queue.length === model.SESSION_SIZE && first.newCount === model.SESSION_SIZE, "a new day is a short set of new cards");
assert(first.queue[0] === cards[0].id, "new cards follow deck order");

const records = {};
sampleCards.slice(0, 3).forEach((card, index) => {
  records[card.id] = { ease: 2.5, interval: 1, repetitions: 1, lapses: 0, due: index === 0 ? "2026-11-28" : "2026-11-30" };
});
const mixed = model.buildQueue({
  cards: sampleCards,
  records,
  category: "all",
  today,
  sessionSize: 4
});
assert(mixed.queue[0] === sampleCards[0].id, "oldest due card comes first");
assert(mixed.dueCount === 3 && mixed.newCount === 1, "due cards fill before new cards");
assert(mixed.queue.length === 4, "session stays capped");

const skipped = model.buildQueue({
  cards: sampleCards,
  records: {},
  category: "all",
  today,
  sessionSize: 3,
  excludeIds: new Set([sampleCards[0].id])
});
assert(skipped.queue[0] === sampleCards[1].id, "excludeIds skips cards already in the set");

const session = { date: today, queue: ["a", "b", "c"], index: 0, requeues: {} };
const requeued = model.advanceSession(session, "a", "again");
assert(requeued.queue.join(",") === "a,b,c,a" && requeued.index === 1, "again returns later in the set");
const done = model.advanceSession({ ...session, queue: ["a"], index: 0, requeues: { a: model.REQUEUE_LIMIT } }, "a", "again");
assert(done.queue.length === 1 && done.index === 1, "again stops requeueing after the limit");

const streak = model.nextStreak(4, "2026-11-29", today);
assert(streak.streak === 5 && streak.lastStudyDate === today, "streak grows from yesterday");
assert(model.nextStreak(5, today, today).streak === 5, "same-day review keeps the streak");
assert(model.nextStreak(9, "2026-11-20", today).streak === 1, "a gap starts a fresh streak without extra fields");

const saved = model.normalizeState(JSON.parse(JSON.stringify({
  version: 1,
  records: { "key-a0": good },
  streak: 2,
  lastStudyDate: today,
  category: "Intervals",
  sessions: {
    Intervals: { date: today, queue: ["int-perfect-unison"], index: 1, requeues: { "int-perfect-unison": 1 } }
  }
})));
assert(saved.records["key-a0"].due === good.due, "records survive a storage round trip");
assert(saved.sessions.Intervals.index === 1, "session index survives a reload");
assert(saved.category === "Intervals", "category filter survives a reload");
assert(model.normalizeState("{").records, "bad storage falls back");
assert(Object.keys(model.normalizeState(null).records).length === 0, "empty storage is empty");

const month = model.addDays("2026-11-30", 1);
assert(month === "2026-12-01", "due dates cross month boundaries");

const product = require("../theory-cards-product");
const songs = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "data", "song-decodes.json"), "utf8"));
assert(Array.isArray(songs.songs) && songs.songs.length >= 3, "starter songs");
const songIds = new Set();
songs.songs.forEach((song) => {
  assert(song.id && !songIds.has(song.id), `song id ${song.id}`);
  songIds.add(song.id);
  assert(song.title && song.pattern && song.summary && song.blurb, `${song.id} copy`);
  assert(!Object.prototype.hasOwnProperty.call(song, "lyrics"), `${song.id} must not store lyrics`);
  assert(Array.isArray(song.cards) && song.cards.length >= 3 && song.cards.length <= 8, `${song.id} card count`);
  song.cards.forEach((card) => {
    assert(card.front && card.back && card.why, `${card.id} fields`);
    assert(!Object.prototype.hasOwnProperty.call(card, "lyrics"), `${card.id} lyrics`);
    if (!card.audio) {
      assert(model.expandCardAudio(card.audio) === null, `${card.id} text only`);
      return;
    }
    const spec = model.expandCardAudio(card.audio);
    assert(spec && spec.events.length > 0, `${card.id} audio`);
    spec.events.forEach((event) => {
      event.midi.forEach((midi) => {
        assert(midi >= 48 && midi <= 84, `${card.id} stays on the on-screen keyboard (${midi})`);
      });
    });
  });
});

const free = product.emptyProduct();
assert(product.canOpenSession(free, "2026-11-30", "all", false).ok, "first session is open");
const claimed = product.claimSession(free, "2026-11-30", "all");
assert(claimed.usage.sessionDate === "2026-11-30", "claim records the day");
assert(product.canOpenSession(claimed, "2026-11-30", "all", true).ok, "claimed category resumes");
assert(!product.canOpenSession(claimed, "2026-11-30", "Intervals", false).ok, "a second category waits");
assert(!product.canExtendSession(claimed), "free plan does not add another handful");
assert(product.canOpenDecode(claimed, "2026-11", "four-chord-loop").ok, "first decode");
let decoded = claimed;
["four-chord-loop", "two-five-one", "twelve-bar-blues"].forEach((id) => {
  decoded = product.recordDecode(decoded, "2026-11", id);
});
assert(product.canOpenDecode(decoded, "2026-11", "four-chord-loop").already, "reopening a decode is free");
assert(!product.canOpenDecode(decoded, "2026-11", "amazing-grace-chords").ok, "the fourth decode waits for Pro");
const pro = product.unlockDev(decoded);
assert(product.isPro(pro) && product.canExtendSession(pro), "dev unlock opens Pro");
assert(product.canOpenDecode(pro, "2026-11", "amazing-grace-chords").ok, "Pro decodes are open");
assert(product.lockFree(pro).plan === "free", "dev lock returns to free");
assert(product.normalizeEmail("  Ada@Example.com ") === "ada@example.com", "email is trimmed");
assert(product.normalizeEmail("not-an-email") === "", "bad email is refused");
assert(product.checkoutConfigured("", "", "").reason === "missing", "blank Stripe stays on the waitlist");
assert(product.checkoutConfigured("sk_live_abc", "price_m", "price_y").reason === "live-key-refused", "live keys are refused");
assert(product.checkoutConfigured("sk_test_abc", "price_m", "price_y").ok, "test keys can check out");
assert(!product.checkoutConfigured("sk_test_your_key", "price_m", "price_y").ok, "placeholder test keys stay off");

const songsBeginner = model.starterQueue({
  cards,
  profile: { level: "beginner", goal: "songs" },
  sessionSize: 8
});
assert(!songsBeginner.queue.includes("key-a0"), "songs starter skips A0");
assert(songsBeginner.queue.includes("chord-major"), "songs starter includes a triad");
assert(songsBeginner.queue.some((id) => id.startsWith("prog-")), "songs starter includes a progression");
songsBeginner.queue.forEach((id) => {
  const audio = byId[id].audio;
  if (audio && Array.isArray(audio.midi)) {
    audio.midi.forEach((midi) => assert(midi >= 48, `${id} starter midi ${midi}`));
  }
});

const readingStart = model.starterQueue({
  cards,
  profile: { level: "beginner", goal: "reading" },
  sessionSize: 8
});
assert(readingStart.queue[0] === "key-c4", "reading starts at middle C");
readingStart.queue.filter((id) => id.startsWith("key-")).forEach((id) => {
  assert(["key-c4", "key-d4", "key-e4", "key-f4", "key-g4"].includes(id), `${id} is outside the middle-C set`);
});

const returningStart = model.starterQueue({
  cards,
  profile: { level: "returning", goal: "chords" },
  sessionSize: 8
});
assert(!returningStart.queue.includes("key-a0") && !returningStart.queue.includes("chord-major"), "returning skips absolute basics");

const ranked = model.buildQueue({
  cards: [byId["key-a0"], byId["chord-major"]],
  records: {},
  category: "all",
  today,
  sessionSize: 2,
  profile: { level: "beginner", goal: "songs" }
});
assert(ranked.queue[0] === "chord-major" && ranked.queue[1] === "key-a0", "extreme keyboard cards wait");

function chartNotesInWindow(song) {
  song.cards.forEach((card) => {
    if (!card.audio) return;
    const spec = model.expandCardAudio(card.audio);
    spec.events.forEach((event) => {
      event.midi.forEach((midi) => assert(midi >= 48 && midi <= 84, `${song.id} midi ${midi}`));
    });
  });
}

const four = product.parseChordChart("C G Am F", songs.songs);
assert(four.type === "chart" && four.song.key.indexOf("C") === 0, "C G Am F is in C");
assert(four.song.pattern === "I – V – vi – IV", `numerals ${four.song.pattern}`);
chartNotesInWindow(four.song);

const jazz = product.parseChordChart("Dm7 G7 Cmaj7", songs.songs);
assert(jazz.type === "chart" && jazz.song.key.indexOf("C") === 0, "Dm7 G7 Cmaj7 is in C");
assert(jazz.song.pattern === "ii7 – V7 – I7", `two-five ${jazz.song.pattern}`);
chartNotesInWindow(jazz.song);

const inG = product.parseChordChart("Key of G: G D Em C", songs.songs);
assert(inG.song.key.indexOf("G") === 0, "optional key is kept");
assert(inG.song.pattern === "I – V – vi – IV", `G numerals ${inG.song.pattern}`);

const named = product.parseChordChart("Amazing Grace", songs.songs);
assert(named.type === "song" && named.song.id === "amazing-grace-chords", "a name searches the built-in list");

const withWords = product.parseChordChart("C G Am F amazing grace how sweet", songs.songs);
assert(withWords.type === "chart" && withWords.song.title === "Your chords", "extra words are not stored as a title");
assert(JSON.stringify(withWords.song).indexOf("sweet") === -1, "lyric words are dropped");

assert(!product.shouldOfferPro(product.emptyProduct()), "the Pro wall waits until a daily set is finished");
const finishedSet = product.markFinishedSet(product.emptyProduct());
assert(product.shouldOfferPro(finishedSet), "the Pro wall opens after the free set");
assert(!product.shouldOfferPro(product.unlockDev(finishedSet)), "Pro does not see the wall");

const intervalStart = model.starterQueue({
  cards,
  profile: { level: "beginner", goal: "intervals" },
  sessionSize: 8
});
assert(intervalStart.queue[0].indexOf("int-") === 0, `intervals start on ${intervalStart.queue[0]}`);
assert(intervalStart.queue.indexOf("key-a0") === -1, "intervals skip A0");

const triadStart = model.starterQueue({
  cards,
  profile: { level: "beginner", goal: "triads" },
  sessionSize: 8
});
assert(triadStart.queue[0] === "chord-major" && triadStart.queue[1] === "chord-minor", "triads open by hearing major, then minor");

const scaleRank = model.buildQueue({
  cards: [byId["chord-major"], byId["scale-major"]],
  records: {},
  category: "all",
  today,
  sessionSize: 2,
  profile: { level: "beginner", goal: "scales" }
});
assert(scaleRank.queue[0] === "scale-major", "a scales goal studies scales before triads");

const mastery = model.topicMastery(cards, { "chord-major": { repetitions: 1 } });
const triadsTopic = mastery.find((topic) => topic.id === "triads");
assert(triadsTopic && triadsTopic.level === 2 && triadsTopic.known === 1 && triadsTopic.total === 17, "triad mastery counts known cards");
const heard = model.heardExample(byId["chord-major"]);
assert(heard && heard.line.indexOf("I–V–vi–IV") !== -1 && heard.audio, "a triad can point at one real-music example");
const topicOnly = model.buildQueue({
  cards,
  records: {},
  category: "topic:keys",
  today,
  sessionSize: 4,
  profile: { level: "beginner", goal: "keys" }
});
assert(topicOnly.queue.every((id) => byId[id].category === "Key Signatures" || byId[id].category === "Circle of Fifths"), "a topic deck stays inside that topic");
assert(product.checkoutPlan("lifetime").mode === "payment", "lifetime checkout is a one-time payment");
assert(product.checkoutPlan("monthly").mode === "subscription" && product.checkoutPlan("yearly").mode === "subscription", "month and year stay subscriptions");

const folded = model.fitMidiRange([21]);
assert(folded.length === 1 && folded[0] >= 48 && folded[0] <= 84, "a low note can be moved into the window");
assert(model.fitMidiRange([67, 71, 74]).join(",") === "67,71,74", "in-range chords stay put");
model.WELCOME_AUDIO.events.forEach((event) => {
  event.midi.forEach((midi) => assert(midi >= 48 && midi <= 84, `welcome midi ${midi}`));
});
const roundTrip = product.normalizeProduct(JSON.parse(JSON.stringify(claimed)));
assert(roundTrip.usage.sessionCategory === "all", "product usage survives a reload");

const majorDiagram = model.keyboardDiagram(byId["chord-major"].audio, byId["chord-major"].front);
assert(majorDiagram && majorDiagram.low === 60 && majorDiagram.high === 72, "a triad sits on one octave around middle C");
assert(majorDiagram.changes.length === 1, "a triad is one chord");
const majorNotes = majorDiagram.changes[0].notes;
assert(majorNotes.some((note) => note.midi === 60 && note.role === "root" && note.label === "R"), "triad root is blue-coded R");
assert(majorNotes.some((note) => note.midi === 64 && note.role === "third"), "triad 3rd is marked");
assert(majorNotes.some((note) => note.midi === 67 && note.role === "fifth"), "triad 5th is marked");
assert(majorDiagram.legend.map((item) => item.label).join("|") === "Root|3rd|5th|Other tones labeled|Ring = shared with the previous chord", "the legend stays the same on every card");

const third = model.keyboardDiagram(byId["int-major-3rd"].audio);
assert(third && third.changes[0].notes.length === 2, "an interval marks two notes");
assert(third.changes[0].notes[0].role === "root" && third.changes[0].notes[1].role === "third", "a major 3rd is root and 3rd");

const scale = model.keyboardDiagram(byId["scale-major"].audio);
assert(scale && scale.changes.length === 1 && scale.changes[0].notes.length === 8, "a major scale shows eight steps");
assert(scale.changes[0].notes[0].label === "1" && scale.changes[0].notes[2].label === "3" && scale.changes[0].notes[4].label === "5", "scale degrees 1, 3 and 5 are labeled");

const progression = model.keyboardDiagram(byId["prog-i-iv-v"].audio, byId["prog-i-iv-v"].front);
assert(progression && progression.changes.length === 4, "I–IV–V draws four chords, including the return home");
assert(progression.changes.map((change) => change.numeral).join(" ") === "I IV V I", "numerals stay on their own from the chord names");
assert(progression.changes[1].name === "F" && progression.changes[1].numeral === "IV", "the IV chord is named separately");
assert(progression.changes[1].notes.some((note) => note.role === "root" && note.midi % 12 === 5), "F's root is F");
assert(progression.changes[2].notes.some((note) => note.role === "root" && note.midi % 12 === 7), "G's root is G");
assert(progression.changes[0].notes.some((note) => note.midi === 60) && progression.changes[1].notes.some((note) => note.midi === 60), "the common tone stays put");
assert(progression.changes[1].shared.indexOf(0) !== -1, "the note shared with the previous chord is marked");
assert(progression.changes[2].notes.map((note) => note.midi).join(",") !== progression.changes[0].notes.map((note) => note.midi).join(","), "V is not another copy of I");
assert(progression.changes[3].shared.indexOf(7) !== -1, "the return home rings the tone it keeps");
assert(progression.changes.every((change) => change.low === 60 && change.high === 72 && change.notes.every((note) => note.midi >= 60 && note.midi <= 72)), "each chord sits on the middle-C octave");

const turned = model.keyboardDiagram(byId["prog-ii-v-i"].audio, byId["prog-ii-v-i"].front);
assert(turned && turned.changes[0].numeral === "ii" && turned.changes[0].name.indexOf("D") === 0, "ii–V–I does not call the first chord I");

const foundKey = model.keyboardDiagram(byId["key-a0"].audio);
assert(foundKey && foundKey.changes[0].notes[0].midi === 21 && foundKey.low <= 21 && foundKey.low % 12 === 0, "finding A0 keeps the real key");

const heardLoop = model.keyboardDiagram(model.WELCOME_AUDIO, "Heard in: I–V–vi–IV pop loop");
assert(heardLoop && heardLoop.changes.map((change) => change.numeral).join(" ") === "I V vi IV", "a heard-in loop keeps its numerals");
assert(heardLoop.changes[2].name.indexOf("A") === 0, "vi in that loop is an A minor chord");
assert(heardLoop.changes[2].notes.some((note) => note.role === "third" && note.midi % 12 === 0), "Am's 3rd is C");
assert(new Set(heardLoop.changes.map((change) => change.notes.map((note) => note.midi).join(","))).size === 4, "each chord of the loop has its own voicing");
assert(heardLoop.changes[1].shared.length > 0 && heardLoop.changes[3].notes.some((note) => note.role === "root" && note.midi % 12 === 5), "the loop voice-leads and F's root is F");
const majorColor = model.heardExample(byId["int-major-3rd"]);
const majorColorDiagram = model.keyboardDiagram(majorColor.audio, majorColor.line);
assert(majorColor && majorColor.line.indexOf("triad") !== -1 && majorColorDiagram.changes.length === 1, "a major 3rd points at one triad, not the pop loop");
const minorColor = model.heardExample(byId["int-minor-3rd"]);
assert(model.keyboardDiagram(minorColor.audio).changes.length === 1 && minorColor.audio.midi.indexOf(63) !== -1, "a minor 3rd points at a minor triad");

assert(byId["int-octave"].front === "How big is an octave?", "octave question uses an");
assert(byId["chord-aug"].front === "What notes make an augmented triad?", "augmented triad question uses an");

console.log(`theory cards ok: ${audioCards} audio, ${textCards} text, session ${model.SESSION_SIZE}, songs ${songs.songs.length}`);
