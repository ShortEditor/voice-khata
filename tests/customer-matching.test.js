"use strict";
const fs = require("fs");
let pass = 0, fail = 0;
const eq = (n, a, b) => { const ok = JSON.stringify(a) === JSON.stringify(b); ok ? pass++ : (fail++, console.log("FAIL", n, "got", JSON.stringify(a), "want", JSON.stringify(b))); };

const created = [];
const mk = () => ({ textContent: "", innerHTML: "", className: "", id: "", style: {}, disabled: false, dataset: {},
  classList: { toggle() {}, add() {}, remove() {} }, setAttribute() {},
  appendChild(c) { this.children = (this.children || []).concat(c); }, addEventListener(ev, fn) { if (ev === "click") { this.__click = fn; created.push(this); } } });
const els = {};
const store = {};
global.localStorage = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } };
global.document = { documentElement: {}, getElementById: (id) => (els[id] = els[id] || mk()), querySelectorAll: () => [], createElement: () => mk() };
global.window = {};
let recogQueue = [];
class FakeRec {
  abort() { setTimeout(() => this.onend && this.onend(), 0); }
  start() {
    const s = recogQueue.shift();
    setTimeout(() => {
      if (s && s.hang) return;
      if (s && s.dup) { this.onresult({ results: [[{ transcript: s.text }]] }); this.onresult({ results: [[{ transcript: "SECOND" }]] }); }
      else if (s) this.onresult({ results: [[{ transcript: s.text }]] });
      else this.onend && this.onend();
    }, 0);
  }
}
global.window.SpeechRecognition = FakeRec;
global.speechSynthesis = global.window.speechSynthesis = { getVoices: () => [], speak: (u) => setTimeout(() => u.onend && u.onend(), 0) };
global.SpeechSynthesisUtterance = class { constructor(t) { this.text = t; } };
global.fetch = async () => ({ ok: false, status: 404 }); // cloud voice unavailable in tests -> fallback path
global.Audio = class {};
const src = fs.readFileSync(process.argv[2] || require("path").join(__dirname, "..", "app.js"), "utf8");
eval(src + "\n;globalThis.__a = { parseEntry, isQuery, state, balances, handleTranscript, onMic, savePending, discardPending, findCustomer, totals, extractName };");
const A = globalThis.__a;
const w = (ms = 40) => new Promise((r) => setTimeout(r, ms));
const reply = () => (els["reply-box"].children || []).map((c) => c.textContent).join("|") || els["reply-box"].innerHTML;
(async () => {
const seed = (list) => { A.state.entries.length = 0; for (const [c, t, a] of list) A.state.entries.push({ ts: 1, customer: c, type: t, amount: a, raw: "" }); };
const names = () => [...A.balances().values()].map((c) => c.name).sort();

  // Exact phone case: Telugu "Tharun gave 50 rupees" with Tharun already in the ledger
  let p;
  seed([["తరుణ్", "credit", 200], ["రమేష్", "credit", 200]]);
  p = A.parseEntry("తరుణ్ 50 రూపాయలు ఇచ్చాడు");
  eq("screenshot case: existing customer matched", [p.customer, p.type, p.amount, p.isNew, p.similar], ["తరుణ్", "payment", 50, false, []]);
  for (const [u, ty] of [["తరుణ్ గారు 50 రూపాయలు కట్టాడు", "payment"],
    ["తరుణ్ 100 రూపాయలు తీసుకున్నాడు", "credit"], ["తరుణ్ దగ్గర 100 రూపాయలు బాకీ", "credit"], ["తరుణ్ 50 రూపాయలు చెల్లించాడు", "payment"]]) {
    p = A.parseEntry(u);
    eq("te inflection: " + u, [p.customer, p.type, p.isNew], ["తరుణ్", ty, false]);
  }
  // end to end through the real mic + confirm path: no duplicate customer, balance goes down
  recogQueue = [{ text: "తరుణ్ 50 రూపాయలు ఇచ్చాడు" }, { text: "yes" }];
  await A.onMic(); await w();
  eq("flow: customers unchanged", names(), ["తరుణ్", "రమేష్"]);
  eq("flow: balance 200-50", A.findCustomer("తరుణ్").balance, 150);
  // new Telugu name with a verb: verb must not become part of the name
  seed([]);
  p = A.parseEntry("సురేష్ 50 రూపాయలు ఇచ్చాడు");
  eq("verb not in new name", [p.customer, p.type], ["సురేష్", "payment"]);
  p = A.parseEntry("సురేష్ 70 రూపాయలు చెప్పాడు");
  eq("unknown te verb dropped", p.customer, "సురేష్");
  // who gave to whom: unclear direction must ask, never default
  seed([["తరుణ్", "credit", 200]]);
  for (const u of ["నేను తరుణ్‌కి 50 రూపాయలు ఇచ్చాను", "తరుణ్‌కి 100 రూపాయలు ఇవ్వాలి", "తరుణ్‌కి 50 రూపాయలు ఇచ్చాడు", "తరుణ్ 50 రూపాయలు తీసుకున్నాను"]) {
    p = A.parseEntry(u);
    eq("direction unclear -> ask: " + u, [p.customer, p.type], ["తరుణ్", null]);
  }
  eq("customer owes (ఇవ్వాలి) is credit", A.parseEntry("తరుణ్ 100 రూపాయలు ఇవ్వాలి").type, "credit");
  eq("customer gave is payment", A.parseEntry("తరుణ్ 100 రూపాయలు ఇచ్చాడు").type, "payment");
  // Ganesh's rule: "icchadu" = he paid (reduces what he owes); "ivvali" = he should give (he owes)
  seed([["Tharun", "credit", 200], ["తరుణ్", "credit", 200]]);
  const sem = [
    ["Tharun 50 icchadu", "payment", "Tharun"], ["Tharun 50 rupayalu icchadu", "payment", "Tharun"], ["Tharun ichadu 50", "payment", "Tharun"],
    ["Tharun 50 ichhadu", "payment", "Tharun"], ["Tharun 50 icchindi", "payment", "Tharun"], ["Tharun 50 kattadu", "payment", "Tharun"],
    ["Tharun 100 ivvali", "credit", "Tharun"], ["Tharun 100 ivvaali", "credit", "Tharun"], ["Tharun daggara 100 ivvali", "credit", "Tharun"],
    ["Tharun 100 tisukunnadu", "credit", "Tharun"], ["Tharun garu 100 ivvali", "credit", "Tharun"],
    ["Tharunki 50 icchadu", null, "Tharun"], ["Tharun ki 50 icchadu", null, "Tharun"],
    ["nenu Tharun ki 50 ichanu", null, "Tharun"], ["nenu Tharun ki 100 ivvali", null, "Tharun"],
    ["Tharun 50 ivvaledu", null, "Tharun"], ["Tharun 50 icchaledu", null, "Tharun"],
    ["naaku Tharun 50 icchadu", "payment", "Tharun"],
    ["తరుణ్ 50 రూపాయలు ఇచ్చాడు", "payment", "తరుణ్"], ["తరుణ్ 50 ఇచ్చింది", "payment", "తరుణ్"], ["తరుణ్ 50 ఇచ్చారు", "payment", "తరుణ్"],
    ["తరుణ్ 100 ఇవ్వాలి", "credit", "తరుణ్"], ["తరుణ్ 100 ఇవ్వాల్సి ఉంది", "credit", "తరుణ్"], ["తరుణ్ 100 తీసుకున్నాడు", "credit", "తరుణ్"],
    ["తరుణ్ 50 ఇవ్వలేదు", null, "తరుణ్"], ["తరుణ్ 50 ఇవ్వడు", null, "తరుణ్"], ["నేను తరుణ్ 50 ఇచ్చాను", null, "తరుణ్"],
    ["నాకు తరుణ్ 50 ఇచ్చాడు", "payment", "తరుణ్"],
  ];
  for (const [u, ty, cu] of sem) { p = A.parseEntry(u); eq("semantics: " + u, [p.type, p.customer], [ty, cu]); }
  // a verb must never leak into a brand-new name either
  seed([]);
  for (const u of ["Suresh 50 icchadu", "Suresh 100 ivvali"]) { p = A.parseEntry(u); eq("tenglish new name clean: " + u, p.customer, "Suresh"); }
  // near-match to an existing customer is asked, never auto-merged or auto-created
  seed([["Tharun", "credit", 200]]);
  p = A.parseEntry("Tarun paid 50");
  eq("similar flagged", [p.customer, p.similar, p.type], ["Tarun", ["Tharun"], "payment"]);
  recogQueue = [{ text: "Tarun paid 50" }, { text: "yes" }, { text: "yes" }];
  await A.onMic(); await w(80);
  eq("similar yes -> merged into Tharun after explicit yes", [A.state.entries.length, names()], [2, ["Tharun"]]);
  seed([["Tharun", "credit", 200]]);
  recogQueue = [{ text: "Tarun paid 50" }, { text: "no" }, { text: "yes" }];
  await A.onMic(); await w(80);
  eq("similar no -> new customer after explicit no", names(), ["Tarun", "Tharun"]);
  seed([["Tharun", "credit", 200]]);
  recogQueue = [{ text: "Tarun paid 50" }, { hang: true }];
  created.length = 0;
  A.onMic(); await w(80);
  eq("no answer -> nothing saved, still asking", [A.state.entries.length, A.state.phase], [1, "listening-confirm"]);
  created.find((e) => e.id === "pick-new").__click(); await w(80);
  created.find((e) => e.id === "confirm-no").__click(); await w(80);
  eq("tap new then discard -> still nothing saved", [A.state.entries.length, names()], [1, ["Tharun"]]);
  // unrelated new name next to existing customers is allowed and flagged as new
  seed([["Ramesh", "credit", 200]]);
  p = A.parseEntry("Suresh credit 100");
  eq("unrelated new name", [p.customer, p.similar, p.isNew], ["Suresh", [], true]);
  // two known customers in one sentence: do not pick one
  seed([["Ramesh", "credit", 200], ["Suresh", "credit", 100]]);
  p = A.parseEntry("Ramesh Suresh paid 50");
  eq("two known names -> ask", p.customer, null);
  // longer name wins over its own prefix
  seed([["Ramesh", "credit", 1], ["Ramesh Kumar", "credit", 1]]);
  eq("longest known name", A.parseEntry("Ramesh Kumar paid 10").customer, "Ramesh Kumar");
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
