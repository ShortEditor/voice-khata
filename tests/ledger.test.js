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
  // ---- parser ----
  let p = A.parseEntry("Ramesh credit 200 rupees");
  eq("en credit", [p.kind, p.amount, p.type, p.customer], ["entry", 200, "credit", "Ramesh"]);
  p = A.parseEntry("ramesh paid 150");
  eq("en payment", [p.type, p.amount, p.customer], ["payment", 150, "Ramesh"]);
  p = A.parseEntry("Suresh 300 rupees");
  eq("no cue -> ask, never guess", [p.type, p.customer, p.amount], [null, "Suresh", 300]);
  p = A.parseEntry("200 rupees");
  eq("no name", [p.customer, p.type], [null, null]);
  eq("negative", A.parseEntry("Ramesh credit minus 50").reason, "negative");
  eq("negative sign", A.parseEntry("Ramesh credit -50").reason, "negative");
  eq("zero", A.parseEntry("Ramesh credit 0").reason, "noAmount");
  eq("missing amount", A.parseEntry("Ramesh credit").reason, "noAmount");
  eq("thousands comma", A.parseEntry("Ramesh credit 1,200 rupees").amount, 1200);
  p = A.parseEntry("రమేష్ ఖాతాలో 38 రూపాయలు రాయి");
  eq("te credit", [p.type, p.amount, p.customer], ["credit", 38, "రమేష్"]);
  p = A.parseEntry("రమేష్ 150 రూపాయలు చెల్లించాడు");
  eq("te payment", [p.type, p.amount, p.customer], ["payment", 150, "రమేష్"]);
  p = A.parseEntry("రమేష్‌కి 38 రూపాయలు");
  eq("te ambiguous asks", p.type, null);
  p = A.parseEntry("रमेश के खाते में 200 रुपये उधार");
  eq("hi credit", [p.type, p.amount, p.customer], ["credit", 200, "रमेश"]);
  p = A.parseEntry("रमेश ने 150 रुपये जमा किए");
  eq("hi payment", [p.type, p.amount, p.customer], ["payment", 150, "रमेश"]);
  p = A.parseEntry("Ramesh credit 200 and paid 100");
  eq("both cues -> ask", p.type, null);
  eq("query total", A.isQuery("how much is pending in total"), { customer: null });
  eq("query customer", A.isQuery("how much does Ramesh owe").customer, "Ramesh");
  eq("entry not query", A.isQuery("Ramesh credit 200"), null);

  // ---- flows through real onMic (voice yes) ----
  recogQueue = [{ text: "Ramesh credit 200 rupees" }, { text: "yes" }];
  await A.onMic(); await w();
  eq("voice save: entries", A.state.entries.length, 1);
  eq("voice save: record", [A.state.entries[0].customer, A.state.entries[0].type, A.state.entries[0].amount], ["Ramesh", "credit", 200]);
  eq("nothing saved before confirm was the read-back", A.state.phase, "idle");

  recogQueue = [{ text: "Ramesh paid 50" }, { text: "yes" }];
  await A.onMic(); await w();
  eq("balance after payment", A.findCustomer("ramesh").balance, 150);

  // ambiguous direction: asks, saves nothing, then type by voice
  recogQueue = [{ text: "Suresh 300 rupees" }, { text: "credit" }, { text: "yes" }];
  await A.onMic(); await w(80);
  eq("ambiguous resolved by voice then saved", [A.state.entries.length, A.state.entries[2] && A.state.entries[2].type], [3, "credit"]);

  // ambiguous + yes must not save
  recogQueue = [{ text: "Gopal 90 rupees" }, { text: "yes" }, { hang: true }];
  const n0 = A.state.entries.length;
  A.onMic(); await w(80);
  eq("yes on ambiguous does NOT save", A.state.entries.length, n0);
  eq("still asking", A.state.pending && A.state.pending.type, null);
  created.length = 0;
  await A.discardPending(); await w();

  // plain no discards
  recogQueue = [{ text: "Ramesh credit 70" }, { text: "no" }];
  const n1 = A.state.entries.length;
  await A.onMic(); await w();
  eq("no discards", [A.state.entries.length, A.state.pending], [n1, null]);

  // correction: "no 50" keeps customer and type
  recogQueue = [{ text: "Ramesh credit 30" }, { text: "no 50" }, { text: "yes" }];
  await A.onMic(); await w(80);
  const last = A.state.entries[A.state.entries.length - 1];
  eq("correction", [last.customer, last.type, last.amount], ["Ramesh", "credit", 50]);

  // missing name asked back
  recogQueue = [{ text: "credit 100 rupees" }, { text: "Anil" }, { text: "yes" }];
  await A.onMic(); await w(120);
  const l2 = A.state.entries[A.state.entries.length - 1];
  eq("missing name asked then saved", [l2.customer, l2.type, l2.amount], ["Anil", "credit", 100]);

  // negative / garbled
  const n2 = A.state.entries.length;
  recogQueue = [{ text: "Ramesh credit minus 20" }];
  await A.onMic(); await w();
  eq("negative saves nothing", A.state.entries.length, n2);
  recogQueue = [{ text: "blah blah" }];
  await A.onMic(); await w();
  eq("garbled saves nothing", A.state.entries.length, n2);
  recogQueue = [null];
  await A.onMic(); await w();
  eq("silence saves nothing", A.state.entries.length, n2);

  // duplicate callback: only first result used
  recogQueue = [{ text: "Meena credit 40", dup: true }, { text: "yes" }];
  await A.onMic(); await w(80);
  eq("duplicate callback ignored", A.state.entries.filter((e) => e.customer === "Meena").length, 1);

  // undo
  const n3 = A.state.entries.length;
  recogQueue = [{ text: "undo" }];
  await A.onMic(); await w();
  eq("undo", A.state.entries.length, n3 - 1);

  // query by voice
  recogQueue = [{ text: "how much does Ramesh owe" }];
  await A.onMic(); await w();
  eq("query reply mentions amount", /owes you 200 rupees/.test(reply()), true);
  recogQueue = [{ text: "how much does Zed owe" }];
  await A.onMic(); await w();
  eq("unknown customer", /no customer called Zed/.test(reply()), true);

  // tap Save while mic still listening
  const n4 = A.state.entries.length;
  recogQueue = [{ text: "Ravi credit 22" }, { hang: true }];
  created.length = 0;
  A.onMic(); await w(80);
  eq("phase while listening", A.state.phase, "listening-confirm");
  created.find((e) => e.id === "confirm-yes").__click(); await w(80);
  eq("tap save once", [A.state.entries.length, A.state.phase], [n4 + 1, "idle"]);
  // tap type button on ambiguous
  recogQueue = [{ text: "Ravi 10" }, { hang: true }, { hang: true }];
  created.length = 0;
  A.onMic(); await w(80);
  created.find((e) => e.id === "pick-payment").__click(); await w(80);
  eq("tap picks type then asks confirm", A.state.pending && A.state.pending.type, "payment");
  created.length = 0;
  await A.discardPending(); await w();

  // persistence
  eq("persisted", JSON.parse(store["voice-khata-ledger-v2"]).length, A.state.entries.length);
  // fallback status visible
  eq("fallback status shown", /unavailable/.test(els["voice-mode"].textContent), true);

  // ---- server validation (JS) ----
  const tts = require("/downloads/wispr-round2/vk2/api/tts.js");
  eq("tts ok te", tts.validate({ text: "రమేష్ ఖాతాలో 200 రూపాయలు బాకీ", lang: "te" }).language_code, "te-IN");
  eq("tts ok en", tts.validate({ text: "Saved.", lang: "en" }).language_code, "en-IN");
  eq("tts too long", tts.validate({ text: "a".repeat(201), lang: "en" }).error, "bad_length");
  eq("tts empty", tts.validate({ text: "   ", lang: "en" }).error, "bad_length");
  eq("tts bad lang", tts.validate({ text: "hi", lang: "fr" }).error, "bad_lang");
  eq("tts proto lang", tts.validate({ text: "hi", lang: "__proto__" }).error, "bad_lang");
  eq("tts ctrl chars", tts.validate({ text: "a\u0000b", lang: "en" }).error, "bad_chars");
  eq("tts non-string", tts.validate({ text: 5, lang: "en" }).error, "bad_request");
  eq("tts 200 telugu chars ok", tts.validate({ text: "అ".repeat(200), lang: "te" }).text.length, 200);
  eq("origin same", tts.sameOrigin({ headers: { origin: "https://x.app", host: "x.app" } }), true);
  eq("origin other", tts.sameOrigin({ headers: { origin: "https://evil.com", host: "x.app" } }), false);
  eq("origin missing", tts.sameOrigin({ headers: { host: "x.app" } }), false);
  // handler without key -> 503 (needs same origin)
  delete process.env.SARVAM_API_KEY;
  const out = {}; const res = { setHeader() {}, end(b) { out.body = b; }, set statusCode(v) { out.code = v; } };
  await tts({ method: "POST", headers: { origin: "https://x.app", host: "x.app" }, body: { text: "hi", lang: "en" } }, res);
  eq("no key -> 503", out.code, 503);
  await tts({ method: "GET", headers: {} }, res);
  eq("GET -> 405", out.code, 405);
  await tts({ method: "POST", headers: { origin: "https://evil.com", host: "x.app" }, body: {} }, res);
  eq("cross-origin -> 403", out.code, 403);

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
