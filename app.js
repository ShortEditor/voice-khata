/* Voice Khata - a spoken customer ledger (katha) for small shops.
 *
 * Input: Web Speech API (SpeechRecognition) in the browser.
 * Output: optional cloud voice through our own /api/tts endpoint (Sarvam Bulbul,
 * key kept on the server), otherwise the device's speechSynthesis voice. The
 * screen always says which voice is in use.
 * Understanding: bounded rule-based parsing of everyday ledger phrases in
 * English, Telugu and Hindi. It is NOT open-ended language understanding:
 * what it cannot parse gets an honest "I did not catch that", and nothing is
 * saved until the entry is read back and confirmed by voice or tap.
 *
 * Ledger meaning (kept deliberately small):
 *   credit  = the customer took goods on credit, so they owe more
 *   payment = the customer paid, so they owe less
 * balance = credits - payments, per customer. If the words do not say which
 * one it is, the app ASKS; it never guesses. No money moves anywhere, no bank,
 * no interest, no dates. Records live in this browser's localStorage only.
 */
"use strict";

const LOCALES = {
  en: { recog: "en-IN", speech: "en-IN" },
  te: { recog: "te-IN", speech: "te-IN" },
  hi: { recog: "hi-IN", speech: "hi-IN" },
};

const UI = {
  en: {
    tagline: "Your shop ledger, by voice",
    micIdle: "Tap and speak", micListening: "Listening...",
    heard: "I heard",
    pendingLabel: "Total pending from customers",
    pendingSub: (n) => (n === 0 ? "No customers yet" : n + (n === 1 ? " customer owes you" : " customers owe you")),
    customersHeading: "Customers", recentHeading: "Recent entries",
    emptyCustomers: "No customers yet. Say: Ramesh credit 200 rupees.",
    emptyRecent: "Saved entries will appear here.",
    confirmAsk: "Save this?", saveBtn: "Save", discardBtn: "Discard", creditBtn: "Credit", paymentBtn: "Payment",
    saved: "Saved.", discarded: "Discarded. Say the entry again when you are ready.",
    noAmount: "I did not catch an amount. Say it with a number, like: Ramesh credit 200 rupees.",
    negativeAmount: "I cannot record a negative amount. Please say a positive number.",
    notHeard: "I did not catch that. Please try again.",
    notUnderstood: "I can add credit or payments for a customer, and tell you what a customer owes. Please say an entry or ask a question.",
    needName: "Which customer is this for? Please say the name.",
    similarAsk: (n, c) => `I heard "${n}". Is this ${c}, or a new customer? Say yes for ${c}, or no for new.`,
    newBtn: (n) => `New customer: ${n}`, newNote: "New customer", aiNote: "AI suggestion, please check it.",
    askType: "Is this credit given, or a payment received? Say credit or payment.",
    confirmPromptVoice: "Say yes to save, or no to discard.",
    yesWords: ["yes", "yeah", "yep", "ok", "okay", "save", "sure", "correct", "right", "haan", "sari"],
    noWords: ["no", "nope", "cancel", "discard", "wrong", "nahi", "vaddu"],
    undoWords: ["undo", "remove last", "delete last"],
    undone: "Removed the last entry.", nothingToUndo: "There is nothing to undo.",
    describeCredit: (n, a) => `Credit: ${n} owes ${a} rupees more`,
    describePayment: (n, a) => `Payment: ${n} paid ${a} rupees`,
    owes: (n, a) => `${n} owes you ${a} rupees.`,
    advance: (n, a) => `${n} has paid ${a} rupees in advance.`,
    settled: (n) => `${n} has nothing pending.`,
    unknownCustomer: (n) => `I have no customer called ${n}.`,
    totalOwed: (a, n) => `Total pending is ${a} rupees from ${n} customers.`,
    nothingPending: "Nothing is pending right now.",
    examples: 'Try: "Ramesh credit 200 rupees" - "Ramesh paid 150" - "how much does Ramesh owe?" - "undo"',
    noSupport: "This browser has no speech recognition. Please use Chrome or Edge.",
    modeDevice: "Voice: device voice now, realistic voice when available", modeCloud: "Voice: Sarvam Bulbul (cloud)",
    modeFallback: "Cloud voice unavailable, using this device's voice",
    foot: "Entries are saved only on this device. Your browser's speech service may process what you say, and reply text (including customer names) is sent to Sarvam AI to make the voice, and when the rules cannot understand a sentence, that sentence and your customer names are sent to a Sarvam AI model for a suggestion. Wispr x Scaler Build for Bharat, theme: Everyday access for all.",
    youSaid: "Saved",
  },
  te: {
    tagline: "మీ దుకాణం ఖాతా, గళంతో",
    micIdle: "మాట్లాడండి", micListening: "వింటున్నాను...",
    heard: "నేను విన్నది",
    pendingLabel: "కస్టమర్ల నుండి మొత్తం బాకీ",
    pendingSub: (n) => (n === 0 ? "ఇంకా కస్టమర్లు లేరు" : n + " మంది కస్టమర్లు బాకీ ఉన్నారు"),
    customersHeading: "కస్టమర్లు", recentHeading: "ఇటీవలి ఎంట్రీలు",
    emptyCustomers: "ఇంకా కస్టమర్లు లేరు. ఇలా చెప్పండి: రమేష్ ఖాతాలో 200 రూపాయలు బాకీ.",
    emptyRecent: "సేవ్ చేసిన ఎంట్రీలు ఇక్కడ కనిపిస్తాయి.",
    confirmAsk: "సేవ్ చేయమంటారా?", saveBtn: "సేవ్", discardBtn: "వదిలేయి", creditBtn: "బాకీ", paymentBtn: "జమ",
    saved: "సేవ్ చేశాను.", discarded: "వదిలేశాను. సిద్ధమైనప్పుడు మళ్ళీ చెప్పండి.",
    noAmount: "మొత్తం వినిపించలేదు. సంఖ్యతో చెప్పండి, ఉదాహరణకు: రమేష్ ఖాతాలో 200 రూపాయలు.",
    negativeAmount: "నెగటివ్ మొత్తం నమోదు చేయలేను. సానుకూల సంఖ్య చెప్పండి.",
    notHeard: "వినిపించలేదు. మళ్ళీ ప్రయత్నించండి.",
    notUnderstood: "కస్టమర్‌కు బాకీ లేదా జమ నమోదు చేయగలను, ఎంత బాకీ ఉందో చెప్పగలను. ఎంట్రీ చెప్పండి లేదా ప్రశ్న అడగండి.",
    needName: "ఏ కస్టమర్ కోసం? పేరు చెప్పండి.",
    similarAsk: (n, c) => `నేను "${n}" విన్నాను. ఇది ${c} నా, లేక కొత్త కస్టమరా? ${c} అయితే అవును, కొత్త అయితే కాదు అనండి.`,
    newBtn: (n) => `కొత్త కస్టమర్: ${n}`, newNote: "కొత్త కస్టమర్", aiNote: "AI సూచన, దయచేసి సరిచూడండి.",
    askType: "ఇది బాకీనా లేక జమనా? బాకీ లేదా జమ అని చెప్పండి.",
    confirmPromptVoice: "సేవ్ చేయాలంటే అవును, వద్దంటే వద్దు అని చెప్పండి.",
    yesWords: ["అవును", "సరే", "ఓకే", "సేవ్", "yes", "ok", "save"],
    noWords: ["వద్దు", "కాదు", "రద్దు", "no", "cancel"],
    undoWords: ["అన్డూ", "చివరిది తీసేయి", "undo"],
    undone: "చివరి ఎంట్రీ తీసేశాను.", nothingToUndo: "తీసేయడానికి ఏమీ లేదు.",
    describeCredit: (n, a) => `${n} ఖాతాలో ${a} రూపాయలు బాకీ`,
    describePayment: (n, a) => `${n} నుండి ${a} రూపాయలు జమ`,
    owes: (n, a) => `${n} మీకు ${a} రూపాయలు ఇవ్వాలి.`,
    advance: (n, a) => `${n} ముందే ${a} రూపాయలు చెల్లించారు.`,
    settled: (n) => `${n} ఖాతాలో బాకీ లేదు.`,
    unknownCustomer: (n) => `${n} అనే కస్టమర్ లేరు.`,
    totalOwed: (a, n) => `మొత్తం బాకీ ${a} రూపాయలు, ${n} మంది కస్టమర్లు.`,
    nothingPending: "ఇప్పుడు ఏ బాకీ లేదు.",
    examples: 'ప్రయత్నించండి: "రమేష్ ఖాతాలో 200 రూపాయలు బాకీ" - "రమేష్ 150 చెల్లించాడు" - "రమేష్ ఎంత బాకీ?" - "అన్డూ"',
    noSupport: "ఈ బ్రౌజర్‌లో స్పీచ్ రెకగ్నిషన్ లేదు. Chrome లేదా Edge వాడండి.",
    modeDevice: "వాయిస్: ఈ ఫోన్ స్వంత వాయిస్", modeCloud: "వాయిస్: Sarvam Bulbul (క్లౌడ్)",
    modeFallback: "క్లౌడ్ వాయిస్ అందుబాటులో లేదు, ఈ ఫోన్ వాయిస్ వాడుతున్నాను",
    foot: "ఎంట్రీలు ఈ పరికరంలోనే సేవ్ అవుతాయి. మీరు చెప్పేది మీ బ్రౌజర్ స్పీచ్ సర్వీస్ ప్రాసెస్ చేయవచ్చు, వాయిస్ కోసం జవాబు టెక్స్ట్ (కస్టమర్ పేర్లతో సహా) Sarvam AI కి వెళ్తుంది. నియమాలు వాక్యాన్ని అర్థం చేసుకోలేకపోతే, ఆ వాక్యం మరియు కస్టమర్ పేర్లు సూచన కోసం Sarvam AI మోడల్‌కు వెళ్తాయి. Wispr x Scaler Build for Bharat.",
    youSaid: "సేవ్",
  },
  hi: {
    tagline: "आपकी दुकान का खाता, आवाज़ से",
    micIdle: "टैप करें और बोलें", micListening: "सुन रहा हूँ...",
    heard: "मैंने सुना",
    pendingLabel: "ग्राहकों से कुल बाकी",
    pendingSub: (n) => (n === 0 ? "अभी कोई ग्राहक नहीं" : n + " ग्राहकों का बाकी है"),
    customersHeading: "ग्राहक", recentHeading: "हाल की एंट्री",
    emptyCustomers: "अभी कोई ग्राहक नहीं। बोलें: रमेश के खाते में 200 रुपये उधार।",
    emptyRecent: "सेव की गई एंट्री यहाँ दिखेंगी।",
    confirmAsk: "सेव करूँ?", saveBtn: "सेव", discardBtn: "छोड़ें", creditBtn: "उधार", paymentBtn: "जमा",
    saved: "सेव हो गया।", discarded: "छोड़ दिया। तैयार होने पर फिर से बोलें।",
    noAmount: "रकम समझ नहीं आई। संख्या के साथ बोलें, जैसे: रमेश के खाते में 200 रुपये उधार।",
    negativeAmount: "ऋणात्मक रकम दर्ज नहीं कर सकता। धनात्मक संख्या बोलें।",
    notHeard: "सुनाई नहीं दिया। फिर से कोशिश करें।",
    notUnderstood: "मैं ग्राहक का उधार या जमा दर्ज कर सकता हूँ और बता सकता हूँ कि कितना बाकी है। एंट्री बोलें या सवाल पूछें।",
    needName: "यह किस ग्राहक के लिए है? नाम बोलें।",
    similarAsk: (n, c) => `मैंने "${n}" सुना। क्या यह ${c} है या नया ग्राहक? ${c} के लिए हाँ, नए के लिए नहीं बोलें।`,
    newBtn: (n) => `नया ग्राहक: ${n}`, newNote: "नया ग्राहक", aiNote: "AI सुझाव, कृपया जाँच लें।",
    askType: "यह उधार है या जमा? उधार या जमा बोलें।",
    confirmPromptVoice: "सेव करने के लिए हाँ, छोड़ने के लिए नहीं कहें।",
    yesWords: ["हाँ", "हां", "ठीक", "सही", "सेव", "yes", "ok", "save", "theek"],
    noWords: ["नहीं", "रद्द", "छोड़", "no", "cancel", "nahi"],
    undoWords: ["अंडू", "आखिरी हटाओ", "undo"],
    undone: "आखिरी एंट्री हटा दी।", nothingToUndo: "हटाने के लिए कुछ नहीं है।",
    describeCredit: (n, a) => `${n} के खाते में ${a} रुपये उधार`,
    describePayment: (n, a) => `${n} से ${a} रुपये जमा`,
    owes: (n, a) => `${n} को ${a} रुपये देने हैं।`,
    advance: (n, a) => `${n} ने ${a} रुपये पहले ही दे रखे हैं।`,
    settled: (n) => `${n} का कुछ बाकी नहीं है।`,
    unknownCustomer: (n) => `${n} नाम का कोई ग्राहक नहीं है।`,
    totalOwed: (a, n) => `कुल बाकी ${a} रुपये, ${n} ग्राहक।`,
    nothingPending: "अभी कुछ बाकी नहीं है।",
    examples: 'कहकर देखें: "रमेश के खाते में 200 रुपये उधार" - "रमेश ने 150 जमा किए" - "रमेश का कितना बाकी है?" - "अंडू"',
    noSupport: "इस ब्राउज़र में स्पीच रिकग्निशन नहीं है। Chrome या Edge इस्तेमाल करें।",
    modeDevice: "आवाज़: इस फ़ोन की अपनी आवाज़", modeCloud: "आवाज़: Sarvam Bulbul (क्लाउड)",
    modeFallback: "क्लाउड आवाज़ उपलब्ध नहीं, इस फ़ोन की आवाज़ इस्तेमाल हो रही है",
    foot: "एंट्री सिर्फ इसी डिवाइस पर सेव होती हैं। आपकी बोली आपके ब्राउज़र की स्पीच सर्विस प्रोसेस कर सकती है, और आवाज़ के लिए जवाब का टेक्स्ट (ग्राहक नामों सहित) Sarvam AI को भेजा जाता है। अगर नियम वाक्य समझ न पाएँ, तो वह वाक्य और ग्राहक नाम सुझाव के लिए Sarvam AI मॉडल को भेजे जाते हैं। Wispr x Scaler Build for Bharat.",
    youSaid: "सेव",
  },
};

/* ---------- parsing (bounded, rule-based) ---------- */

const CREDIT_CUES = ["credit", "udhar", "udhaar", "baki", "baaki", "owes", "owe", "due", "on account", "katha", "khata",
  "ఉద్దెర", "అప్పు", "బాకీ", "బాకి", "ఖాతా", "తీసుకున్న", "తీసుకెళ్", "ఇవ్వాల", "ivvali", "ivvaali", "ivvalsi", "ivvalasi", "tisukunnadu", "thisukunnadu", "teesukunnadu", "tesukunnadu", "tisukundi", "tisukunnaru", "उधार", "बाकी", "खाते", "खाता"];
const PAYMENT_CUES = ["paid", "pays", "payment", "repaid", "returned", "cleared", "settled", "jama", "received", "got from",
  "చెల్లించ", "కట్టా", "కట్టి", "జమ", "ఇచ్చ", "ఇచ్చి", "icchadu", "ichadu", "ichhadu", "icchindi", "ichindi", "icharu", "iccharu", "icchesadu", "ichesadu", "kattadu", "kattindi", "chellinchadu", "తిరిగి", "चुका", "जमा", "वापस"];
const QUERY_WORDS = ["how much", "kitna", "kitne", "balance", "total", "pending", "who owes", "ఎంత", "ఎన్ని", "మొత్తం",
  "బ్యాలెన్స్", "कितना", "कितने", "बैलेंस", "कुल"];
const STOP = new Set(["rupees", "rupee", "rupaye", "rupaya", "rs", "rs.", "₹", "for", "to", "from", "of", "in", "on", "the", "a", "an",
  "add", "write", "put", "note", "ledger", "entry", "account", "his", "her", "he", "she", "please", "me", "my", "how", "much", "does", "do",
  "is", "what", "whats", "show", "tell", "who", "has", "have", "hai", "ne", "ka", "ki", "ke", "ko", "se", "mein",
  "రూపాయలు", "రూపాయి", "రూపాయల", "రాయి", "రాయండి", "చేయి", "చేయండి", "కి", "కు", "నుండి", "నుంచి", "లో", "ఇవ్వాలి", "ఉంది", "దగ్గర", "గారు", "గారి", "చెప్పు", "చెప్పండి", "ఎంత",
  "किए", "किया", "किये", "करो", "करें", "दिया", "दिए", "gave", "took", "रुपये", "रुपया", "रु", "को", "से", "के", "की", "का", "में", "लिखो", "लिखें", "ने", "दो", "डालो", "जोड़ो", "है", "बताओ", "बताइए", "कितना", "कुल"]);
const STOP_TENGLISH = ["ki", "ku", "garu", "gaaru", "daggara", "dagara", "nundi", "nunchi", "rupayalu", "rupai", "rupaayalu", "ni", "tho", "nenu", "naaku", "naku", "inka", "ippudu"];
for (const w of STOP_TENGLISH) STOP.add(w);
const AMOUNT_RE = /(\d+(?:\.\d+)?)/;
const NEGATIVE_HINT = /(^|\s)(minus|negative|माइनस|మైనస్)(\s|$)/u;
const TE_VERB_END = /^[\u0C00-\u0C7F]{4,}(ాడు|ింది|ారు|ాను|ాము|ాడా|ారా)$/u;
const TE_SUFFIX = /(కి|కు|ని|తో|గారి|గారు)$/u;

function includesAny(text, words) {
  const t = text.toLowerCase();
  return words.some((w) => t.includes(w.toLowerCase()));
}

function cleanNumbers(s) { return s.replace(/(\d),(?=\d{3}\b)/g, "$1"); }

// Telugu "give/take" verbs flip meaning with who the subject is ("Tharun gave" vs "I gave Tharun").
// First-person verbs, or a name marked with కి/కు (to ...), make the direction unclear: ask, never default.
const GIVE_VERB = /ఇచ్చ|ఇవ్వ|ఇస్త|తీసుకున్న|తీసుకెళ్|\b(icch|ich+|ivv|iyy|tisuk|thisuk|teesuk|tesuk)/iu;
const FIRST_PERSON = /(ఇచ్చాను|ఇచ్చాము|ఇచ్చాం|ఇస్తాను|ఇస్తాము|తీసుకున్నాను|తీసుకున్నాము|తీసుకున్నాం|నేను|\b(ichanu|icchanu|ichaanu|ichhanu|ichaanu|tisukunnanu|thisukunnanu|nenu)\b)/iu;
const NEGATED = /(లేదు|లేదా|ఇవ్వడు|ఇవ్వరు|\b(ledu|ledhu|ivvadu|ivvaru)\b|ivvaledu|ivvaledhu)/iu;
const SELF_WORDS = /^(నాకు|naaku|naku)$/iu;
function giveDirectionUnclear(lower) {
  const t = lower.replace(/[\u200c\u200d]/g, "");
  if (!GIVE_VERB.test(t)) return false;
  if (FIRST_PERSON.test(t) || NEGATED.test(t)) return true;
  return t.split(/[\s,.?!]+/u).some((w) => !SELF_WORDS.test(w) && !/^(రూపాయ|ఖాతా|rupa)/iu.test(w) &&
    (/^(ki|ku|కి|కు)$/iu.test(w) || /[\u0C00-\u0C7F]{2,}(కి|కు)$/u.test(w) || /^[a-z]{4,}(ki|ku)$/i.test(w) && !/^(rupayalu|rupayalaku)/i.test(w)));
}
function detectType(lower) {
  if (giveDirectionUnclear(lower)) return null;
  const c = includesAny(lower, CREDIT_CUES), p = includesAny(lower, PAYMENT_CUES);
  if (c && !p) return "credit";
  if (p && !c) return "payment";
  return null; // none or both: ask, never guess
}

function isCueToken(tok) {
  const l = tok.toLowerCase();
  for (const c of [...CREDIT_CUES, ...PAYMENT_CUES]) {
    const cl = c.toLowerCase();
    if (/^[a-z.]+$/.test(cl)) { if (l === cl) return true; }
    else if (l.startsWith(cl) || (cl.length >= 3 && l.includes(cl))) return true;
  }
  return false;
}

// romanised Telugu helper words that are never part of a name ("Anil 80 baaki undi")
const ROM_TE_FILLER = new Set(["undi", "undhi", "unnadi", "unde", "vundi", "vunnadi"]);

function extractName(raw, amountText) {
  let s = cleanNumbers(raw);
  if (amountText) s = s.replace(amountText, " ");
  s = s.replace(/\bon account\b|\bgot from\b|\bwho owes\b|\bhow much\b/gi, " ");
  const toks = s.split(/[\s,.?!]+/u).filter(Boolean);
  const keep = [];
  for (let tok of toks) {
    const l = tok.toLowerCase();
    if (STOP.has(l) || isCueToken(tok) || /^\d/.test(tok) || ROM_TE_FILLER.has(l)) continue;
    if (TE_VERB_END.test(tok)) continue; // Telugu verb forms like చెప్పాడు are never names
    if (QUERY_WORDS.some((q) => l === q)) continue;
    if (/[\u0C00-\u0C7F]/.test(tok)) { const t2 = tok.replace(TE_SUFFIX, ""); if (t2.length >= 2) tok = t2; }
    keep.push(tok);
  }
  if (!keep.length) return null;
  const name = keep.slice(0, 2).join(" ");
  return name.replace(/^[a-z]/, (c) => c.toUpperCase()).replace(/ ([a-z])/g, (m, c) => " " + c.toUpperCase());
}


/* ---------- matching what was said to customers that already exist ---------- */
const norm = (s) => s.toLowerCase().replace(/[\u200c\u200d]/g, "").replace(/\s+/g, " ").trim();
function lev(a, b) {
  const x = [...a], y = [...b];
  let prev = Array.from({ length: y.length + 1 }, (_, i) => i);
  for (let i = 1; i <= x.length; i++) {
    const cur = [i];
    for (let j = 1; j <= y.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (x[i - 1] === y[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[y.length];
}
// Which existing customer does this sentence name? Telugu attaches endings to names
// (తరుణ్‌కి, తరుణ్ గారు), so a word that starts with a known name counts, up to 4 extra letters.
function matchKnown(raw) {
  const text = " " + norm(raw).replace(/[,.?!]/g, " ") + " ";
  const toks = text.trim().split(" ");
  const hits = [];
  for (const c of balances().values()) {
    const key = norm(c.name);
    if (key.length < 2) continue;
    let ok = false;
    if (key.includes(" ")) ok = text.includes(" " + key + " ") || text.includes(" " + key);
    else ok = toks.some((t) => t === key || (/[\u0C00-\u0C7F]/.test(key) && t.startsWith(key) && t.length - key.length <= 4 && !/^\d/.test(t)) || (/^[a-z]+$/.test(key) && /^(ki|ku|garu|gaaru|ni|tho)$/.test(t.slice(key.length)) && t.startsWith(key)));
    if (ok) hits.push({ name: c.name, key });
  }
  const best = hits.filter((h) => !hits.some((o) => o !== h && o.key.length > h.key.length && o.key.includes(h.key)));
  if (best.length === 1) return { name: best[0].name };
  if (best.length > 1) return { ambiguous: best.map((h) => h.name) };
  return null;
}
// Names that are close to, but not the same as, an existing customer. Never auto-merged: the user decides.
function similarTo(name) {
  const k = norm(name), out = [];
  for (const c of balances().values()) {
    const ck = norm(c.name);
    if (ck === k) continue;
    const near = lev(k, ck) <= Math.max(1, Math.floor(Math.min([...k].length, [...ck].length) / 4));
    const prefix = Math.min([...k].length, [...ck].length) >= 3 && (ck.startsWith(k) || k.startsWith(ck));
    if (near || prefix) out.push(c.name);
  }
  return out.slice(0, 2);
}

function parseEntry(text) {
  const raw = cleanNumbers(text.trim());
  const lower = raw.toLowerCase();
  if (NEGATIVE_HINT.test(lower) || /-\s?\d/.test(raw)) return { kind: "error", reason: "negative" };
  const m = raw.match(AMOUNT_RE);
  if (!m) return { kind: "error", reason: "noAmount" };
  const amount = parseFloat(m[1]);
  if (!isFinite(amount) || amount <= 0) return { kind: "error", reason: "noAmount" };
  const type = detectType(lower);
  const known = matchKnown(raw);
  if (known && known.name) return { kind: "entry", amount, type, customer: known.name, raw, similar: [], isNew: false };
  if (known && known.ambiguous) return { kind: "entry", amount, type, customer: null, raw, similar: [], isNew: false };
  const customer = extractName(raw, m[0]);
  const similar = customer ? similarTo(customer) : [];
  return { kind: "entry", amount, type, customer, raw, similar, isNew: !!customer && balances().size > 0 };
}

/* ---------- optional AI fallback (never decides; only suggests, user still confirms) ---------- */
// Called only when the rules could not settle who or which direction. Skipped on purpose when the
// rules saw an unclear "who gave to whom" (first person, "to" marker, negation): that must be asked.
async function aiAssist(parsed, fetchImpl) {
  if (!parsed || parsed.kind !== "entry") return parsed;
  const rulesDone = parsed.type && parsed.customer && !(parsed.similar && parsed.similar.length);
  if (rulesDone) return parsed;
  if (giveDirectionUnclear((parsed.raw || "").toLowerCase())) return parsed;
  const known = [...balances().values()].slice(0, 30);
  const customers = known.map((c, i) => ({ id: "c" + (i + 1), name: c.name }));
  let out = null;
  try {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 6500);
    const r = await (fetchImpl || fetch)("/api/understand", { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sentence: parsed.raw, customers }), signal: ctl.signal });
    clearTimeout(timer);
    if (!r.ok) return parsed;
    out = await r.json();
  } catch (e) { return parsed; }
  if (!out || typeof out !== "object") return parsed;
  const next = { ...parsed };
  let used = false;
  // amount always stays what the rules read from the spoken digits
  if (!next.type && (out.direction === "credit" || out.direction === "payment")) { next.type = out.direction; used = true; }
  const idx = typeof out.customer_id === "string" && /^c\d+$/.test(out.customer_id) ? parseInt(out.customer_id.slice(1), 10) - 1 : -1;
  if ((!next.customer || (next.similar && next.similar.length)) && idx >= 0 && known[idx]) {
    next.customer = known[idx].name; next.similar = []; next.resolved = true; next.isNew = false; used = true;
  } else if (!next.customer && out.customer_id === "new" && typeof out.new_name === "string" && norm(parsed.raw).includes(norm(out.new_name))) {
    next.customer = out.new_name.trim(); next.similar = similarTo(next.customer); next.isNew = known.length > 0; used = true;
  }
  if (used) next.ai = true;
  return next;
}

function isQuery(text) {
  const t = text.toLowerCase();
  if (/\d/.test(t)) return null;
  const hasQ = includesAny(t, QUERY_WORDS) || /\b(owe|owes)\b/.test(t) || /(ఎంత|कितना|कितने|बाकी)/u.test(t);
  if (!hasQ) return null;
  return { customer: extractName(text, null) };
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

/* ---------- state and ledger ---------- */

const state = {
  lang: "en",
  recognizing: false,
  phase: "idle", // idle | listening-entry | confirming | listening-confirm
  pending: null,
  entries: [],
  activeRec: null,
  ttsMode: "device", // device | cloud | fallback
  ttsOff: false,
};
const STORE_KEY = "voice-khata-ledger-v2";
const $ = (id) => document.getElementById(id);

function loadEntries() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    state.entries = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(state.entries)) state.entries = [];
  } catch (e) { state.entries = []; }
}
function persist() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(state.entries)); } catch (e) { /* session-only */ }
}
const keyOf = (n) => n.trim().toLowerCase();

function balances() {
  const map = new Map();
  for (const e of state.entries) {
    const k = keyOf(e.customer);
    const cur = map.get(k) || { name: e.customer, balance: 0, last: 0 };
    cur.balance += e.type === "credit" ? e.amount : -e.amount;
    cur.last = Math.max(cur.last, e.ts);
    map.set(k, cur);
  }
  return map;
}
function findCustomer(name) {
  const map = balances();
  const k = keyOf(name);
  if (map.has(k)) return map.get(k);
  const hits = [...map.values()].filter((c) => keyOf(c.name).startsWith(k) || k.startsWith(keyOf(c.name)));
  return hits.length === 1 ? hits[0] : null;
}
function totals() {
  let owed = 0, count = 0;
  for (const c of balances().values()) if (c.balance > 0) { owed += c.balance; count++; }
  return { owed, count };
}
const fmt = (n) => (Number.isInteger(n) ? String(n) : n.toFixed(2));

/* ---------- speech ---------- */

function pickVoice(locale) {
  const voices = window.speechSynthesis ? speechSynthesis.getVoices() : [];
  const prefix = locale.split("-")[0];
  return voices.find((v) => v.lang === locale) || voices.find((v) => v.lang && v.lang.startsWith(prefix)) || null;
}

function speakDevice(text) {
  return new Promise((resolve) => {
    if (!window.speechSynthesis) { resolve(); return; }
    const u = new SpeechSynthesisUtterance(text);
    const locale = LOCALES[state.lang].speech;
    u.lang = locale;
    const v = pickVoice(locale);
    if (v) u.voice = v;
    u.onend = () => resolve();
    u.onerror = () => resolve();
    speechSynthesis.speak(u);
  });
}

async function speakCloud(text) {
  const ctl = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timer = ctl ? setTimeout(() => ctl.abort(), 7000) : null;
  try {
    const r = await fetch("/api/tts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, lang: state.lang }),
      signal: ctl ? ctl.signal : undefined,
    });
    if (!r.ok) { if (r.status !== 429) state.ttsOff = true; return false; }
    const j = await r.json();
    if (!j || !j.audio) return false;
    const audio = new Audio("data:" + (j.mime || "audio/wav") + ";base64," + j.audio);
    await new Promise((resolve, reject) => {
      audio.onended = resolve;
      audio.onerror = reject;
      audio.play().catch(reject);
    });
    return true;
  } catch (e) {
    state.ttsOff = true;
    return false;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function speak(text) {
  if (!state.ttsOff && typeof fetch === "function") {
    const ok = await speakCloud(text.slice(0, 200));
    if (ok) { setMode("cloud"); return; }
    setMode("fallback");
  }
  await speakDevice(text);
}

function setMode(mode) {
  state.ttsMode = mode;
  const t = UI[state.lang];
  const el = $("voice-mode");
  if (el) el.textContent = mode === "cloud" ? t.modeCloud : mode === "fallback" ? t.modeFallback : t.modeDevice;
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
function stopListening() {
  try { if (state.activeRec && state.activeRec.abort) state.activeRec.abort(); } catch (e) { /* ignore */ }
}

/* ---------- flow ---------- */

function describeEntry(e, t) {
  const amt = fmt(e.amount);
  const who = e.customer || "?";
  return e.type === "credit" ? t.describeCredit(who, amt) : t.describePayment(who, amt);
}

function showReply(text, cls) {
  const box = $("reply-box");
  const p = document.createElement("p");
  if (cls) p.className = cls;
  p.textContent = text;
  box.innerHTML = "";
  box.appendChild(p);
}

function addButtons(box, defs) {
  const row = document.createElement("div");
  row.className = "actions";
  for (const d of defs) {
    const b = document.createElement("button");
    b.type = "button";
    b.id = d.id;
    b.textContent = d.label;
    if (d.primary) b.className = "primary";
    b.addEventListener("click", d.onClick);
    row.appendChild(b);
  }
  box.appendChild(row);
}

const tappable = () => state.phase === "confirming" || state.phase === "listening-confirm";

function showConfirmUI(e, t) {
  const box = $("reply-box");
  box.innerHTML = "";
  const p = document.createElement("p");
  if (!e.type) p.textContent = (e.customer ? e.customer + ": " : "") + fmt(e.amount) + ". " + t.askType;
  else p.textContent = describeEntry(e, t) + ". " + (e.isNew ? t.newNote + ". " : "") + (e.ai ? t.aiNote + " " : "") + t.confirmAsk;
  box.appendChild(p);
  if (!e.type) {
    addButtons(box, [
      { id: "pick-credit", label: t.creditBtn, primary: true, onClick: () => { if (tappable()) chooseType("credit"); } },
      { id: "pick-payment", label: t.paymentBtn, onClick: () => { if (tappable()) chooseType("payment"); } },
    ]);
  } else {
    addButtons(box, [
      { id: "confirm-yes", label: t.saveBtn, primary: true, onClick: () => { if (tappable()) savePending(); } },
      { id: "confirm-no", label: t.discardBtn, onClick: () => { if (tappable()) discardPending(); } },
    ]);
  }
}

async function chooseType(type) {
  stopListening();
  if (!state.pending) return;
  await beginConfirm({ ...state.pending, type });
}

async function savePending() {
  stopListening();
  const t = UI[state.lang];
  const e = state.pending;
  state.pending = null;
  state.phase = "idle";
  if (!e || !e.type || !e.customer) return;
  state.entries.push({ ts: Date.now(), customer: e.customer, type: e.type, amount: e.amount, raw: e.raw });
  persist();
  render();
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

async function askName(parsed) {
  const t = UI[state.lang];
  state.pending = parsed;
  state.phase = "confirming";
  showReply(t.needName, "err");
  await speak(t.needName);
  if (state.phase !== "confirming") return;
  state.phase = "listening-confirm";
  const answer = await listenOnce();
  if (state.phase !== "listening-confirm") return;
  state.phase = "confirming";
  await handleTranscript(answer);
}

function pickCustomer(chosen, asNew) {
  stopListening();
  const p = state.pending;
  if (!p) return Promise.resolve();
  return beginConfirm({ ...p, customer: chosen, similar: [], resolved: true, isNew: !!asNew });
}

async function askSimilar(parsed) {
  const t = UI[state.lang];
  state.pending = parsed;
  state.phase = "confirming";
  const cand = parsed.similar[0];
  const ask = t.similarAsk(parsed.customer, cand);
  const box = $("reply-box");
  box.innerHTML = "";
  const p = document.createElement("p");
  p.textContent = ask;
  box.appendChild(p);
  const defs = parsed.similar.map((c, i) => ({ id: "pick-existing-" + i, label: c, primary: i === 0, onClick: () => { if (tappable()) pickCustomer(c, false); } }));
  defs.push({ id: "pick-new", label: t.newBtn(parsed.customer), onClick: () => { if (tappable()) pickCustomer(parsed.customer, true); } });
  addButtons(box, defs);
  await speak(ask);
  if (state.phase !== "confirming") return;
  state.phase = "listening-confirm";
  const answer = await listenOnce();
  if (state.phase !== "listening-confirm") return;
  state.phase = "confirming";
  await handleTranscript(answer);
}

async function beginConfirm(parsed) {
  const t = UI[state.lang];
  state.pending = parsed;
  state.phase = "confirming";
  if (!parsed.customer) { await askName(parsed); return; }
  if (parsed.similar && parsed.similar.length && !parsed.resolved) { await askSimilar(parsed); return; }
  showConfirmUI(parsed, t);
  const say = parsed.type ? describeEntry(parsed, t) + ". " + t.confirmAsk + " " + t.confirmPromptVoice : fmt(parsed.amount) + ". " + t.askType;
  await speak(say);
  if (state.phase !== "confirming") return; // user tapped while it spoke
  state.phase = "listening-confirm";
  const answer = await listenOnce();
  if (state.phase !== "listening-confirm") return; // user tapped while it listened
  state.phase = "confirming";
  await handleTranscript(answer);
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
    const p = state.pending;
    if (p && p.similar && p.similar.length && !p.resolved) {
      if (isYes(text, t)) { await pickCustomer(p.similar[0], false); return; }
      if (isNo(text, t)) { await pickCustomer(p.customer, true); return; }
      await askSimilar(p); // unclear answer: ask again, never merge silently
      return;
    }
    if (isYes(text, t)) {
      if (p && p.type && p.customer) { await savePending(); return; }
      await beginConfirm(p); // not ready to save yet: ask for what is missing
      return;
    }
    // an amount in the answer is a correction, even after "no" (e.g. "no, 50")
    if (/\d/.test(text) && p) {
      const corr = parseEntry(text.replace(/^\s*(no|nope|नहीं|వద్దు|కాదు)[,.\s]+/iu, ""));
      if (corr.kind === "entry") {
        await beginConfirm({ ...corr, customer: p.resolved ? p.customer : (corr.customer || p.customer), similar: p.resolved ? [] : corr.similar, resolved: p.resolved, isNew: p.resolved ? p.isNew : corr.isNew, type: corr.type || p.type });
        return;
      }
    }
    if (isNo(text, t)) { await discardPending(); return; }
    // missing customer: the answer may just be a name (no amount)
    if (p && !p.customer && !/\d/.test(text)) {
      const nm = extractName(text, null);
      if (nm) { await beginConfirm({ ...p, customer: nm, type: p.type || detectType(text.toLowerCase()) }); return; }
    }
    // a type word alone picks credit/payment for the pending entry
    if (p && !/\d/.test(text)) {
      const ty = detectType(text.toLowerCase());
      if (ty) { await beginConfirm({ ...p, type: ty }); return; }
    }
    // an amount in the answer is a correction (even after "no, 50")
    const parsed = parseEntry(text);
    if (parsed.kind === "entry" && p) {
      await beginConfirm({ ...parsed, customer: parsed.customer || p.customer, type: parsed.type || p.type });
      return;
    }
    await speak(t.confirmPromptVoice);
    state.phase = "listening-confirm";
    const again = await listenOnce();
    if (state.phase !== "listening-confirm") return;
    state.phase = "confirming";
    await handleTranscript(again);
    return;
  }

  if (isUndo(text, t)) {
    if (!state.entries.length) { showReply(t.nothingToUndo, "err"); await speak(t.nothingToUndo); return; }
    state.entries.pop();
    persist();
    render();
    showReply(t.undone, "ok");
    await speak(t.undone);
    return;
  }

  const q = isQuery(text);
  if (q) {
    let msg;
    if (q.customer) {
      const c = findCustomer(q.customer);
      if (!c) msg = t.unknownCustomer(q.customer);
      else if (c.balance > 0) msg = t.owes(c.name, fmt(c.balance));
      else if (c.balance < 0) msg = t.advance(c.name, fmt(-c.balance));
      else msg = t.settled(c.name);
    } else {
      const tt = totals();
      msg = tt.count ? t.totalOwed(fmt(tt.owed), tt.count) : t.nothingPending;
    }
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
  await beginConfirm(await aiAssist(parsed));
}

async function onMic() {
  if (state.recognizing || state.phase === "listening-entry" || state.phase === "listening-confirm") return;
  if (state.phase === "confirming") {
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

function row(html, cls) {
  const li = document.createElement("li");
  if (cls) li.className = cls;
  li.innerHTML = html;
  return li;
}
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

function render() {
  const t = UI[state.lang];
  const tt = totals();
  $("pending-label").textContent = t.pendingLabel;
  $("pending-total").textContent = "\u20B9" + fmt(tt.owed);
  $("pending-sub").textContent = t.pendingSub(tt.count);
  $("customers-heading").textContent = t.customersHeading;
  $("recent-heading").textContent = t.recentHeading;
  const cl = $("customer-list");
  cl.innerHTML = "";
  const customers = [...balances().values()].sort((a, b) => b.last - a.last);
  if (!customers.length) cl.appendChild(row(esc(t.emptyCustomers), "empty"));
  for (const c of customers) {
    const cls = c.balance > 0 ? "owe" : "paid";
    const val = c.balance > 0 ? "\u20B9" + fmt(c.balance) : c.balance < 0 ? "+\u20B9" + fmt(-c.balance) : "\u20B90";
    cl.appendChild(row(`<span class="name">${esc(c.name)}</span><span class="${cls}">${val}</span>`));
  }
  const rl = $("recent-list");
  rl.innerHTML = "";
  const recent = state.entries.slice(-6).reverse();
  if (!recent.length) rl.appendChild(row(esc(t.emptyRecent), "empty"));
  for (const e of recent) {
    const time = new Date(e.ts).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    const sign = e.type === "credit" ? "" : "-";
    rl.appendChild(row(
      `<span class="name">${esc(e.customer)}<span class="meta">${esc(e.type === "credit" ? t.creditBtn : t.paymentBtn)} - ${time}</span></span>` +
      `<span class="${e.type === "credit" ? "owe" : "paid"}">${sign}\u20B9${fmt(e.amount)}</span>`));
  }
}

function setLanguage(lang) {
  state.lang = lang;
  const t = UI[lang];
  document.documentElement.lang = lang;
  document.querySelectorAll(".seg-btn[data-lang]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.lang === lang)));
  $("tagline").textContent = t.tagline;
  $("examples").textContent = t.examples;
  $("foot-note").textContent = t.foot;
  $("heard-text").textContent = "";
  $("reply-box").innerHTML = "";
  state.pending = null;
  state.phase = "idle";
  setMode(state.ttsMode);
  paintMic();
  render();
}

function checkSupport() {
  const hint = $("speech-support-hint");
  if (!Recognition) { hint.textContent = UI.en.noSupport; $("mic-btn").disabled = true; return; }
  hint.textContent = "";
  if (window.speechSynthesis) speechSynthesis.getVoices();
}

function init() {
  loadEntries();
  document.querySelectorAll(".seg-btn[data-lang]").forEach((b) => b.addEventListener("click", () => setLanguage(b.dataset.lang)));
  $("mic-btn").addEventListener("click", onMic);
  setLanguage("en");
  checkSupport();
}

init();
