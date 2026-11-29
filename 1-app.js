/* Voice Khata - a spoken daily ledger. All voice work happens in the browser.
 *
 * Speech recognition: Web Speech API (SpeechRecognition / webkit prefix).
 * Spoken replies: speechSynthesis, best matching installed device voice.
 * Understanding: bounded rule-based parsing of everyday ledger phrasing in
 * English, Telugu and Hindi (amount + spent/received + optional party and
 * purpose). It is NOT open-ended language understanding: anything it cannot
 * parse gets an honest "I did not catch that" reply, and NOTHING is saved
 * until the user confirms the read-back entry by voice or tap.
 *
 * Scope, deliberately: daily expense and income entries with summaries.
 * No loans, debts, credit balances, money movement or bank connection.
 * Records live only in this browser's localStorage on this device.
 */

"use strict";

const LOCALES = {
  en: { recog: "en-IN", speech: "en-IN", label: "English" },
  te: { recog: "te-IN", speech: "te-IN", label: "తెలుగు" },
  hi: { recog: "hi-IN", speech: "hi-IN", label: "हिन्दी" },
};

const UI = {
  en: {
    tagline: "Keep your daily accounts by voice, in your own language.",
    langHeading: "1. Choose your language",
    micHeading: "2. Speak an entry or ask for a summary",
    micIdle: "Tap and speak",
    micListening: "Listening... speak now",
    heard: "I heard",
    ledgerHeading: "3. Today's ledger",
    spentToday: "Spent today",
    receivedToday: "Received today",
    balance: "Balance (all days)",
    emptyLedger: "No entries yet. Your saved entries will appear here.",
    confirmAsk: "Shall I save this?",
    confirmBtn: "Save it",
    cancelBtn: "Discard",
    saved: "Saved.",
    discarded: "Discarded. Speak the entry again whenever you are ready.",
    noAmount: "I did not catch an amount. Please say the entry again with a number, like: 200 rupees for milk.",
    negativeAmount: "I cannot record a negative amount. Please say the amount as a positive number.",
    notHeard: "I did not catch that. Please try again, a little louder.",
    notUnderstood: "I can record daily expenses and income, and answer how much you spent or received. Please say an entry or ask for a summary.",
    confirmPromptVoice: "Say yes to save, or no to discard.",
    yesWords: ["yes", "yeah", "yep", "ok", "okay", "save", "sure", "correct", "right", "haan", "ha", "sari", "sare"],
    noWords: ["no", "nope", "cancel", "discard", "wrong", "nahi", "vaddu", "rad"],
    undoWords: ["undo", "remove last", "delete last"],
    undone: "Removed the last entry.",
    nothingToUndo: "There is nothing to undo.",
    assumedSpent: "I heard this as money spent.",
    summarySpent: (a) => `You spent ${a} rupees today.`,
    summaryReceived: (a) => `You received ${a} rupees today.`,
    summaryBalance: (a) => `Your balance so far is ${a} rupees.`,
    summaryNone: "There are no entries yet.",
    entrySpent: (amt, forWhat) => `Spent ${amt} rupees${forWhat ? " for " + forWhat : ""}`,
    entryReceived: (amt, forWhat) => `Received ${amt} rupees${forWhat ? " for " + forWhat : ""}`,
    partyTo: (p) => ` to ${p}`,
    partyFrom: (p) => ` from ${p}`,
    examples: 'Try: "spent 45 rupees on bus" - "received 500 from amma" - "how much did I spend today?" - "undo"',
    noSupport: "This browser has no speech recognition. Please use Chrome or Edge on desktop or Android.",
    storageNote: "Entries stay on this device only.",
  },
  te: {
    tagline: "మీ రోజువారీ లెక్కలను మీ స్వంత భాషలో, గళంతో నమోదు చేసుకోండి.",
    langHeading: "1. మీ భాషను ఎంచుకోండి",
    micHeading: "2. ఎంట్రీ చెప్పండి లేదా సారాంశం అడగండి",
    micIdle: "టాప్ చేసి మాట్లాడండి",
    micListening: "వింటున్నాను... ఇప్పుడు మాట్లాడండి",
    heard: "నేను విన్నది",
    ledgerHeading: "3. నేటి ఖాతా",
    spentToday: "నేడు ఖర్చు",
    receivedToday: "నేడు వచ్చినది",
    balance: "మిగతా (మొత్తం)",
    emptyLedger: "ఇంకా ఎంట్రీలు లేవు. సేవ్ చేసిన ఎంట్రీలు ఇక్కడ కనిపిస్తాయి.",
    confirmAsk: "దీన్ని సేవ్ చేయమంటారా?",
    confirmBtn: "సేవ్ చేయి",
    cancelBtn: "వదిలేయి",
    saved: "సేవ్ చేశాను.",
    discarded: "వదిలేశాను. సిద్ధమైనప్పుడు ఎంట్రీని మళ్ళీ చెప్పండి.",
    noAmount: "మొత్తం వినిపించలేదు. దయచేసి సంఖ్యతో మళ్ళీ చెప్పండి, ఉదాహరణకు: పాల కోసం 200 రూపాయలు.",
    negativeAmount: "నెగటివ్ మొత్తాన్ని నమోదు చేయలేను. దయచేసి సానుకూల సంఖ్య చెప్పండి.",
    notHeard: "నాకు వినిపించలేదు. దయచేసి కొంచెం గట్టిగా మళ్ళీ ప్రయత్నించండి.",
    notUnderstood: "నేను రోజువారీ ఖర్చులు మరియు ఆదాయాన్ని నమోదు చేయగలను, ఖర్చు లేదా వచ్చిన మొత్తం చెప్పగలను. దయచేసి ఎంట్రీ చెప్పండి లేదా సారాంశం అడగండి.",
    confirmPromptVoice: "సేవ్ చేయాలంటే అవును, వద్దంటే వద్దు అని చెప్పండి.",
    yesWords: ["అవును", "సరే", "ఓకే", "సేవ్", "yes", "ok", "save"],
    noWords: ["వద్దు", "కాదు", "రద్దు", "no", "cancel"],
    undoWords: ["అన్డూ", "చివరిది తీసేయి", "రద్దు చేయి"],
    undone: "చివరి ఎంట్రీ తీసేశాను.",
    nothingToUndo: "తీసేయడానికి ఏమీ లేదు.",
    assumedSpent: "ఇది ఖర్చు అయినట్టు విన్నాను.",
    summarySpent: (a) => `నేడు మీరు ${a} రూపాయలు ఖర్చు చేశారు.`,
    summaryReceived: (a) => `నేడు మీకు ${a} రూపాయలు వచ్చాయి.`,
    summaryBalance: (a) => `మీ మిగతా ఇప్పటివరకు ${a} రూపాయలు.`,
    summaryNone: "ఇంకా ఎంట్రీలు లేవు.",
    entrySpent: (amt, forWhat) => `${forWhat ? forWhat + " కోసం " : ""}${amt} రూపాయలు ఖర్చు`,
    entryReceived: (amt, forWhat) => `${forWhat ? forWhat + " కోసం " : ""}${amt} రూపాయలు వచ్చాయి`,
    partyTo: (p) => ` ${p}కి`,
    partyFrom: (p) => ` ${p} నుండి`,
    examples: 'ప్రయత్నించండి: "బస్ కోసం 45 రూపాయలు ఖర్చు చేశాను" - "అమ్మ నుండి 500 వచ్చాయి" - "నేడు ఎంత ఖర్చు చేశాను?"',
    noSupport: "ఈ బ్రౌజర్‌లో స్పీచ్ రెకగ్నిషన్ లేదు. దయచేసి డెస్క్‌టాప్ లేదా ఆండ్రాయిడ్‌లో Chrome లేదా Edge వాడండి.",
    storageNote: "ఎంట్రీలు ఈ పరికరంలోనే ఉంటాయి.",
  },
  hi: {
    tagline: "अपने रोज़ के हिसाब अपनी भाषा में, आवाज़ से रखें।",
    langHeading: "1. अपनी भाषा चुनें",
    micHeading: "2. एंट्री बोलें या सारांश पूछें",
    micIdle: "टैप करें और बोलें",
    micListening: "सुन रहा हूँ... अब बोलिए",
    heard: "मैंने सुना",
    ledgerHeading: "3. आज का खाता",
    spentToday: "आज का खर्च",
    receivedToday: "आज आया",
    balance: "बैलेंस (कुल)",
    emptyLedger: "अभी कोई एंट्री नहीं। सेव की गई एंट्री यहाँ दिखेंगी।",
    confirmAsk: "क्या इसे सेव करूँ?",
    confirmBtn: "सेव करें",
    cancelBtn: "छोड़ दें",
    saved: "सेव हो गया।",
    discarded: "छोड़ दिया। तैयार होने पर एंट्री फिर से बोलें।",
    noAmount: "रकम समझ नहीं आई। कृपया संख्या के साथ फिर से बोलें, जैसे: दूध के लिए 200 रुपये।",
    negativeAmount: "ऋणात्मक रकम दर्ज नहीं कर सकता। कृपया धनात्मक संख्या बोलें।",
    notHeard: "मुझे सुनाई नहीं दिया। कृपया थोड़ा ऊँचा दोबारा कहें।",
    notUnderstood: "मैं रोज़ का खर्च और आमदनी दर्ज कर सकता हूँ, और बता सकता हूँ कि कितना खर्च या कितना आया। कृपया कोई एंट्री बोलें या सारांश पूछें।",
    confirmPromptVoice: "सेव करने के लिए हाँ, छोड़ने के लिए नहीं कहें।",
    yesWords: ["हाँ", "हां", "ठीक", "सही", "सेव", "yes", "ok", "save", "theek"],
    noWords: ["नहीं", "नहीं चाहिए", "रद्द", "छोड़", "no", "cancel", "nahi"],
    undoWords: ["अंडू", "आखिरी हटाओ", "रद्द करो", "undo"],
    undone: "आखिरी एंट्री हटा दी।",
    nothingToUndo: "हटाने के लिए कुछ नहीं है।",
    assumedSpent: "मैंने इसे खर्च समझा है।",
    summarySpent: (a) => `आज आपने ${a} रुपये खर्च किए।`,
    summaryReceived: (a) => `आज आपको ${a} रुपये मिले।`,
    summaryBalance: (a) => `आपका बैलेंस अब तक ${a} रुपये है।`,
    summaryNone: "अभी कोई एंट्री नहीं है।",
    entrySpent: (amt, forWhat) => `${forWhat ? forWhat + " के लिए " : ""}${amt} रुपये खर्च`,
    entryReceived: (amt, forWhat) => `${forWhat ? forWhat + " के लिए " : ""}${amt} रुपये मिले`,
    partyTo: (p) => ` ${p} को`,
    partyFrom: (p) => ` ${p} से`,
    examples: 'कहकर देखें: "बस के लिए 45 रुपये खर्च" - "अम्मा से 500 मिले" - "आज कितना खर्च हुआ?" - "अंडू"',
    noSupport: "इस ब्राउज़र में स्पीच रिकग्निशन नहीं है। कृपया डेस्कटॉप या Android पर Chrome या Edge इस्तेमाल करें।",
    storageNote: "एंट्री सिर्फ इसी डिवाइस पर रहती हैं।",
  },
};

/* ---------- parsing (bounded, rule-based) ---------- */

const AMOUNT_RE = /(-?\d+(?:\.\d+)?)\s*(?:rupees?|rupaye|rupaya|rs\.?|₹|రూపాయలు|రూపాయి|రూపాయ్|रुपये|रुपया|रु)?/u;
const NEGATIVE_HINT = /(^|\s)(minus|negative|माइनस|మైనస్)/u;

const SPENT_WORDS = [
  "spent", "spend", "paid", "pay", "gave", "give", "bought", "buy", "kharch", "kharcha", "diya", "diye",
  "ఖర్చు", "ఇచ్చాను", "ఇచ్చా", "కొన్నాను", "పెట్టాను",
  "खर्च", "दिया", "दिए", "दी", "खरीदा", "भरा",
];
const RECEIVED_WORDS = [
  "received", "receive", "got", "earn", "earned", "income", "mil gaya", "aaya", "vachayi", "vacchina",
  "వచ్చాయి", "వచ్చిన", "వచ్చింది", "సంపాదించాను",
  "मिले", "मिला", "मिली", "आया", "आये", "आमदनी", "कमाया",
];
const QUERY_WORDS = [
  "how much", "kitna", "kitne", "kitni", "total", "summary", "hisaab", "hisab", "balance",
  "ఎంత", "ఎన్ని", "మొత్తం", "హిసాబ్", "బ్యాలెన్స్",
  "कितना", "कितने", "कितनी", "कुल", "हिसाब", "बैलेंस", "कितनी आय",
];
const SPENT_QUERY_WORDS = ["spend", "spent", "kharch", "ఖర్చు", "खर्च"];
const RECEIVED_QUERY_WORDS = ["receive", "received", "got", "income", "aaya", "వచ్చాయి", "వచ్చిన", "आया", "मिले", "आय"];

function includesAny(text, words) {
  const t = text.toLowerCase();
  return words.some((w) => t.includes(w.toLowerCase()));
}

function parseEntry(text) {
  const raw = text.trim();
  const lower = raw.toLowerCase();
  if (NEGATIVE_HINT.test(lower) || /-\d/.test(raw)) return { kind: "error", reason: "negative" };
  const m = raw.match(AMOUNT_RE);
  if (!m) return { kind: "error", reason: "noAmount" };
  const amount = parseFloat(m[1]);
  if (!isFinite(amount) || amount <= 0) return { kind: "error", reason: amount < 0 ? "negative" : "noAmount" };

  const isReceived = includesAny(lower, RECEIVED_WORDS);
  const isSpent = includesAny(lower, SPENT_WORDS);
  let dir, assumed = false;
  if (isReceived && !isSpent) dir = "received";
  else if (isSpent && !isReceived) dir = "spent";
  else { dir = "spent"; assumed = true; } // both or neither matched: say spent, flag as an explicit assumption

  // party: word(s) before ko/को/కి/కు, or after to/from/se/से/నుండి
  let party = null, partyDir = null, partySpan = null;
  let pm = raw.match(/([\p{L}\p{M}][\p{L}\p{M} .]*?)\s*(?:ko|को|కి|కు)(?=\s|$)/u);
  if (pm && !/^\d/.test(pm[1].trim())) { party = pm[1].trim(); partyDir = "to"; partySpan = pm[0]; }
  if (!party) {
    pm = raw.match(/([\p{L}\p{M}][\p{L}\p{M} .]*?)\s*(?:se|से|నుండి|నుంచి)(?=\s|$)/u);
    if (pm && !/^\d/.test(pm[1].trim()) && pm[1].trim().length > 1) { party = pm[1].trim(); partyDir = "from"; partySpan = pm[0]; }
  }
  if (!party) {
    pm = raw.match(/(?:from|సే)\s+([\p{L}\p{M}][\p{L}\p{M} ]*?)(?=\s|$)/u);
    if (pm && pm[1].trim().length > 1) { party = pm[1].trim(); partyDir = "from"; partySpan = pm[0]; }
  }

  // purpose: work on a cleaned copy - amount, party phrase, pronouns and
  // direction tokens removed - then take what follows for/on (EN) or what
  // precedes ke liye/के लिए/కోసం (HI/TE).
  let cleaned = raw.replace(m[0], " ");
  if (partySpan) cleaned = cleaned.replace(partySpan, " ");
  const stopTokens = new Set([...SPENT_WORDS, ...RECEIVED_WORDS, "i", "me", "my", "mine", "ne", "main", "నేను", "నే", "मैंने", "मैं", "मुझे"].map((w) => w.toLowerCase()));
  cleaned = cleaned.split(/\s+/).filter((tok) => tok && !stopTokens.has(tok.toLowerCase())).join(" ").trim();
  let purpose = null;
  let qm = cleaned.match(/(?:for|on)\s+([\p{L}\p{M}\p{N} ]+)$/u);
  if (qm) purpose = qm[1].trim();
  if (!purpose) {
    qm = cleaned.match(/([\p{L}\p{M}\p{N} ]+?)\s*(?:కోసం|के लिए|ke liye|లिए)/u);
    if (qm) purpose = qm[1].trim();
  }

  return { kind: "entry", amount, dir, party, partyDir, purpose, assumed, raw };
}

function isQuery(text) {
  const t = text.toLowerCase();
  if (!includesAny(t, QUERY_WORDS)) return null;
  if (includesAny(t, RECEIVED_QUERY_WORDS) && !includesAny(t, SPENT_QUERY_WORDS)) return "received";
  if (includesAny(t, SPENT_QUERY_WORDS)) return "spent";
  if (includesAny(t, ["balance", "బ్యాలెన్స్", "बैलेंस", "మిగతా"])) return "balance";
  return "spent";
}

function isYes(text, t) {
  const l = text.toLowerCase().trim();
  return t.yesWords.some((w) => l === w.toLowerCase() || l.startsWith(w.toLowerCase() + " "));
}
function isNo(text, t) {
  const l = text.toLowerCase().trim();
  return t.noWords.some((w) => l === w.toLowerCase() || l.startsWith(w.toLowerCase() + " "));
}
function isUndo(text, t) {
  const l = text.toLowerCase();
  return t.undoWords.some((w) => l.includes(w.toLowerCase()));
}

/* ---------- state ---------- */

const state = {
  lang: "en",
  recognizing: false,
  phase: "idle", // idle | listening-entry | confirming | listening-confirm
  pending: null, // parsed entry awaiting confirmation
  entries: [],
};

const STORE_KEY = "voice-khata-entries-v1";
const $ = (id) => document.getElementById(id);

function loadEntries() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    state.entries = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(state.entries)) state.entries = [];
  } catch (e) { state.entries = []; }
}
function persist() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(state.entries)); } catch (e) { /* storage full/blocked: session-only */ }
}

function isToday(ts) {
  const d = new Date(ts), n = new Date();
  return d.getFullYear() === n.getFullYear() && d.getMonth() === n.getMonth() && d.getDate() === n.getDate();
}
function totals() {
  let spent = 0, received = 0, allSpent = 0, allReceived = 0;
  for (const e of state.entries) {
    if (e.dir === "spent") { allSpent += e.amount; if (isToday(e.ts)) spent += e.amount; }
    else { allReceived += e.amount; if (isToday(e.ts)) received += e.amount; }
  }
  return { spent, received, balance: allReceived - allSpent };
}

/* ---------- speech ---------- */

function pickVoice(locale) {
  const voices = window.speechSynthesis ? speechSynthesis.getVoices() : [];
  const prefix = locale.split("-")[0];
  return voices.find((v) => v.lang === locale) || voices.find((v) => v.lang && v.lang.startsWith(prefix)) || null;
}

function speak(text, { onend } = {}) {
  return new Promise((resolve) => {
    if (!window.speechSynthesis) { if (onend) onend(); resolve(); return; }
    const u = new SpeechSynthesisUtterance(text);
    const locale = LOCALES[state.lang].speech;
    u.lang = locale;
    const v = pickVoice(locale);
    if (v) u.voice = v;
    u.onend = () => { if (onend) onend(); resolve(); };
    u.onerror = () => { if (onend) onend(); resolve(); };
    speechSynthesis.speak(u);
  });
}

const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;

function listenOnce() {
  return new Promise((resolve) => {
    if (!Recognition) { resolve(null); return; }
    const rec = new Recognition();
    rec.lang = LOCALES[state.lang].recog;
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    let settled = false;
    state.activeRec = rec;
    const done = (val) => {
      if (settled) return; // duplicate-callback guard
      settled = true;
      state.recognizing = false;
      paintMic();
      resolve(val);
    };
    rec.onresult = (ev) => {
      const res = ev.results && ev.results[0] && ev.results[0][0];
      done(res ? res.transcript : null);
    };
    rec.onerror = () => done(null);
    rec.onend = () => done(null);
    state.recognizing = true;
    paintMic();
    try { rec.start(); } catch (e) { done(null); }
  });
}

/* ---------- flow ---------- */

function describeEntry(e, t) {
  const amt = e.amount % 1 === 0 ? e.amount : e.amount.toFixed(2);
  let s = e.dir === "spent" ? t.entrySpent(amt, e.purpose) : t.entryReceived(amt, e.purpose);
  if (e.party) s += e.partyDir === "from" ? t.partyFrom(e.party) : t.partyTo(e.party);
  return s;
}

function showReply(text, cls) {
  const box = $("reply-box");
  const p = document.createElement("p");
  if (cls) p.className = cls;
  p.textContent = text;
  box.innerHTML = "";
  box.appendChild(p);
}

function showConfirmUI(e, t) {
  const box = $("reply-box");
  box.innerHTML = "";
  const p = document.createElement("p");
  p.className = "ok";
  p.textContent = describeEntry(e, t) + ". " + (e.assumed ? t.assumedSpent + " " : "") + t.confirmAsk;
  box.appendChild(p);
  const row = document.createElement("div");
  row.className = "lang-row";
  row.style.marginTop = "10px";
  const yes = document.createElement("button");
  yes.className = "lang-btn";
  yes.id = "confirm-yes";
  yes.textContent = t.confirmBtn;
  yes.addEventListener("click", () => { if (state.phase === "confirming" || state.phase === "listening-confirm") savePending(); });
  const no = document.createElement("button");
  no.className = "lang-btn";
  no.id = "confirm-no";
  no.textContent = t.cancelBtn;
  no.addEventListener("click", () => { if (state.phase === "confirming" || state.phase === "listening-confirm") discardPending(); });
  row.appendChild(yes);
  row.appendChild(no);
  box.appendChild(row);
}

function stopListening() {
  try { if (state.activeRec && state.activeRec.abort) state.activeRec.abort(); } catch (e) { /* ignore */ }
}

async function savePending() {
  stopListening();
  const t = UI[state.lang];
  const e = state.pending;
  state.pending = null;
  state.phase = "idle";
  if (!e) return;
  state.entries.push({ ts: Date.now(), amount: e.amount, dir: e.dir, party: e.party, partyDir: e.partyDir, purpose: e.purpose, raw: e.raw });
  persist();
  renderLedger();
  showReply(t.saved + " " + describeEntry(e, t), "ok");
  await speak(t.saved);
}

async function discardPending() {
  stopListening();
  const t = UI[state.lang];
  state.pending = null;
  state.phase = "idle";
  showReply(t.discarded, "err");
  await speak(t.discarded);
}

async function handleTranscript(text) {
  const t = UI[state.lang];
  if (!text) {
    showReply(t.notHeard, "err");
    await speak(t.notHeard);
    return;
  }
  $("heard-text").textContent = t.heard + ': "' + text + '"';

  if (state.phase === "confirming") {
    if (isYes(text, t)) { await savePending(); return; }
    // an amount in the answer means a correction, even after a "no" (e.g. "no, 50"):
    // merge with the pending entry, keeping its direction/party/purpose unless restated
    const parsed = parseEntry(text);
    if (parsed.kind === "entry") {
      const base = state.pending || {};
      const merged = {
        ...parsed,
        dir: parsed.assumed && base.dir ? base.dir : parsed.dir,
        assumed: parsed.assumed && base.dir ? false : parsed.assumed,
        party: parsed.party != null ? parsed.party : (base.party != null ? base.party : null),
        partyDir: parsed.partyDir != null ? parsed.partyDir : (base.partyDir != null ? base.partyDir : null),
        purpose: parsed.purpose != null ? parsed.purpose : (base.purpose != null ? base.purpose : null),
      };
      await beginConfirm(merged);
      return;
    }
    if (isNo(text, t)) { await discardPending(); return; }
    await speak(t.confirmPromptVoice);
    state.phase = "listening-confirm";
    const again = await listenOnce();
    state.phase = "confirming";
    await handleTranscript(again);
    return;
  }

  if (isUndo(text, t)) {
    if (!state.entries.length) { showReply(t.nothingToUndo, "err"); await speak(t.nothingToUndo); return; }
    state.entries.pop();
    persist();
    renderLedger();
    showReply(t.undone, "ok");
    await speak(t.undone);
    return;
  }

  const q = isQuery(text);
  if (q) {
    const tt = totals();
    let msg;
    if (!state.entries.length) msg = t.summaryNone;
    else if (q === "received") msg = t.summaryReceived(tt.received) + " " + t.summaryBalance(tt.balance);
    else if (q === "balance") msg = t.summaryBalance(tt.balance);
    else msg = t.summarySpent(tt.spent) + " " + t.summaryBalance(tt.balance);
    showReply(msg, "ok");
    await speak(msg);
    return;
  }

  const parsed = parseEntry(text);
  if (parsed.kind === "error") {
    const msg = parsed.reason === "negative" ? t.negativeAmount : t.noAmount;
    showReply(msg, "err");
    await speak(msg);
    return;
  }
  await beginConfirm(parsed);
}

async function beginConfirm(parsed) {
  const t = UI[state.lang];
  state.pending = parsed;
  state.phase = "confirming";
  showConfirmUI(parsed, t);
  const say = describeEntry(parsed, t) + ". " + (parsed.assumed ? t.assumedSpent + " " : "") + t.confirmAsk + " " + t.confirmPromptVoice;
  await speak(say);
  // voice confirmation: one more listen; tap buttons remain available the whole time
  if (state.phase !== "confirming") return; // user tapped while it spoke
  state.phase = "listening-confirm";
  const answer = await listenOnce();
  if (state.phase !== "listening-confirm") return; // user tapped while it listened
  state.phase = "confirming";
  await handleTranscript(answer);
}

async function onMic() {
  if (state.recognizing || state.phase === "listening-entry" || state.phase === "listening-confirm") return;
  if (state.phase === "confirming") {
    // mid-confirmation tap: listen for the answer
    state.phase = "listening-confirm";
    const answer = await listenOnce();
    if (state.phase !== "listening-confirm") return;
    state.phase = "confirming";
    await handleTranscript(answer);
    return;
  }
  state.phase = "listening-entry";
  const heard = await listenOnce();
  if (state.phase !== "listening-entry") return;
  state.phase = "idle";
  await handleTranscript(heard);
}

/* ---------- rendering ---------- */

function paintMic() {
  const t = UI[state.lang];
  const btn = $("mic-btn");
  btn.classList.toggle("listening", state.recognizing);
  $("mic-label").textContent = state.recognizing ? t.micListening : t.micIdle;
}

function renderLedger() {
  const t = UI[state.lang];
  const tt = totals();
  $("totals").innerHTML =
    `<span class="debit">${t.spentToday}: ₹${tt.spent}</span>` +
    `<span class="credit">${t.receivedToday}: ₹${tt.received}</span>` +
    `<span>${t.balance}: ₹${tt.balance}</span>`;
  const list = $("ledger-list");
  list.innerHTML = "";
  const todays = state.entries.filter((e) => isToday(e.ts)).slice(-15).reverse();
  if (!todays.length) {
    const li = document.createElement("li");
    li.className = "meta";
    li.textContent = t.emptyLedger;
    list.appendChild(li);
    return;
  }
  for (const e of todays) {
    const li = document.createElement("li");
    const what = e.dir === "spent" ? t.entrySpent(e.amount, e.purpose) : t.entryReceived(e.amount, e.purpose);
    const party = e.party ? (e.partyDir === "from" ? t.partyFrom(e.party) : t.partyTo(e.party)) : "";
    const time = new Date(e.ts).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    li.innerHTML = `<span>${what}${party} <span class="meta">${time}</span></span>` +
      `<span class="${e.dir === "spent" ? "amt-debit" : "amt-credit"}">${e.dir === "spent" ? "-" : "+"}₹${e.amount}</span>`;
    list.appendChild(li);
  }
}

function setLanguage(lang) {
  state.lang = lang;
  const t = UI[lang];
  document.querySelectorAll(".lang-btn[data-lang]").forEach((b) => {
    b.setAttribute("aria-pressed", String(b.dataset.lang === lang));
  });
  $("tagline").textContent = t.tagline;
  $("lang-heading").textContent = t.langHeading;
  $("mic-heading").textContent = t.micHeading;
  $("ledger-heading").textContent = t.ledgerHeading;
  $("examples").textContent = t.examples;
  $("heard-text").textContent = "";
  $("reply-box").innerHTML = "";
  state.pending = null;
  state.phase = "idle";
  paintMic();
  renderLedger();
}

function checkSupport() {
  const hint = $("speech-support-hint");
  if (!Recognition) {
    hint.textContent = UI.en.noSupport;
    $("mic-btn").disabled = true;
    return;
  }
  hint.textContent = "";
  if (window.speechSynthesis) speechSynthesis.getVoices();
}

function init() {
  loadEntries();
  document.querySelectorAll(".lang-btn[data-lang]").forEach((b) => {
    b.addEventListener("click", () => setLanguage(b.dataset.lang));
  });
  $("mic-btn").addEventListener("click", onMic);
  setLanguage("en");
  checkSupport();
}

init();
