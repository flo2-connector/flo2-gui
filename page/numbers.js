/* The named numbers of a shape, beside the shape: a person types another, the shape follows, and it is saved with a reason. Fetched only
   when a file of named steps is opened. flo2 changes the number in the file; the page sends what was there, what it is to be, and why. */
import { readSteps, typedNumber } from "./steps.js";
import { showMade } from "./shape.js";
import { $, el, button, trouble, viewOnly } from "./common.js";
import { newId } from "./designs.js";

export const isSteps = (file) => /\.steps\.json$/i.test(file);
const LONGEST = 30000, plainWords = (n) => String(Number(n.toPrecision(12)));
/* A size in millimetres, in the unit a number is written in. */
const inIts = (mm, unit) => mm / (typedNumber("1", unit) ?? 1);
const sorry = (words) => Object.assign(new Error(words), { forThePerson: true });
/* What was typed and not saved, by file, while this page is open. */
const left = new Map();
addEventListener("beforeunload", (e) => { if ([...left.values()].some((d) => Object.keys(d.typed).length)) e.preventDefault(); });

/* One question at a time goes to the engine, and only the last one asked is answered: a person types faster than a large shape is made. */
function startEngine() {
  let worker, asked = 0, next = null, waiting = null, late;
  const stop = () => { clearTimeout(late); worker?.terminate(); worker = undefined; };
  const failed = (why) => { stop(); const w = waiting; waiting = null; w?.no(sorry(why)); if (next) go(); };
  function go() {
    if (waiting || !next) return;
    [waiting, next] = [next, null];
    if (!worker) {
      worker = new Worker(new URL("./shape-engine.js", import.meta.url), { type: "module" });
      worker.onmessage = ({ data }) => { if (data.ask !== waiting?.ask) return; clearTimeout(late); const w = waiting; waiting = null; if (data.sorry) w.no(sorry(data.sorry)); else w.yes(data); go(); };
      worker.onerror = (e) => { e.preventDefault?.(); console.warn(e.message); failed("The part of this page that works out shapes did not start. Check your connection, then open the shape again."); };
    }
    late = setTimeout(() => failed("This shape takes too long to work out here."), LONGEST);
    worker.postMessage({ ask: waiting.ask, text: waiting.text, values: waiting.values });
  }
  return {
    /* The bodies, or null when something else was asked meanwhile. */
    make: (text, values) => new Promise((yes, no) => { next?.yes(null); next = { ask: ++asked, text, values, yes, no }; go(); }),
    stop() { stop(); next?.yes(null); waiting?.yes(null); next = waiting = null; },
  };
}
const markOf = async (bytes) => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)), (n) => n.toString(16).padStart(2, "0")).join("");

/* Open one. `may`: this person may change the design; `enter(body)` saves (flo2.js); `again()` gives the file's bytes as they are now;
   `changed()` is called when what is told of the shape is another. Gives back { view, told(): what goes in the panel, close() }. */
export async function openNumbers({ box, file, bytes, label, may, enter, again, changed }) {
  let text = new TextDecoder().decode(bytes), saw = await markOf(bytes), read = readSteps(text);
  const engine = startEngine(), draft = left.get(file) ?? { typed: {}, why: "" }; left.set(file, draft);
  let view, over = false, sending = false, sent, said = "", bad = {}, wrong = null;
  const note = el("p", { role: "status", className: "quiet" }), status = (words, how = "quiet") => { note.className = how; note.textContent = words; };
  const known = () => !read.unknown.length, number = (name) => read.numbers.find((n) => n.name === name);

  /* What the person typed, read: { values } by name in millimetres, and `bad`, the names whose words are no size. */
  function values() {
    const out = {}; bad = {};
    for (const [name, words] of Object.entries(draft.typed)) { const v = typedNumber(words, number(name)?.unit); if (v === null) bad[name] = true; else out[name] = v; }
    return out;
  }
  async function follow() {
    if (!known()) return;
    const now = values(), first = Object.keys(bad)[0];
    if (first) { wrong = `"${draft.typed[first]}" is not a size. Type a number, such as ${plainWords(inIts(number(first).value ?? 1, number(first).unit))} ${number(first).unit}.`; status(wrong, "bad"); press(); return; }
    try {
      const made = await engine.make(text, now);
      if (over || !made) return;
      wrong = null; status(said);
      if (view) { view.change(made); sizes(); }
      else { view = showMade(box, made, label); sizes(); const at = document.activeElement; changed(); if (at?.isConnected) at.focus({ preventScroll: true }); } // it may come only now, while they type
    } catch (e) { if (over) return; if (!e.forThePerson) throw e; wrong = view ? `${e.message} The shape shown is the one before.` : e.message; status(wrong, "bad"); if (!view) box.replaceChildren(el("p", { textContent: "There is no shape to show. Why is said beside it." })); }
    press();
  }

  /* ---- the panel ---- */
  const save = button("Save", send), back = button("As it was", () => { draft.typed = {}; said = ""; sent = undefined; fresh(); changed(); follow(); });
  const why = el("textarea", { rows: 2, value: draft.why, maxLength: 2000, oninput: () => { draft.why = why.value; sent = undefined; press(); } });
  const waits = () => Object.keys(draft.typed).length, rest = el("div", { hidden: true }, el("label", {}, "Why it changes, for whoever works on the design next", why), el("div", { className: "actions" }, save, back));
  function press() { rest.hidden = !waits(); save.disabled = sending || !!wrong || !draft.why.trim(); back.disabled = why.disabled = sending; }
  const measures = el("p"), sizes = () => { measures.replaceChildren("Width, depth and height: ", el("strong", { textContent: view.size.map((n) => plainWords(Number(n.toPrecision(4)))).join(" × ") + " mm" })); };
  /* Each place to type stays the same one while the panel is put together anew, with what is in it. */
  const inputs = new Map(), fresh = () => inputs.clear();
  function field(n) {
    if (!may || viewOnly || !known() || !n.typed) return el("p", { className: "sized" }, `${n.name}: `, el("strong", { textContent: n.words }), !n.typed && n.value !== null ? el("span", { className: "quiet", textContent: ` = ${plainWords(Number(inIts(n.value, n.unit).toPrecision(6)))} ${n.unit}, worked out from others` }) : null);
    const input = inputs.get(n.name) ?? el("input", { value: draft.typed[n.name] ?? n.words, inputMode: "decimal", autocomplete: "off", oninput() {
      const v = typedNumber(input.value, n.unit); said = ""; sent = undefined;
      if (v !== null && v === n.value) delete draft.typed[n.name]; else draft.typed[n.name] = input.value;
      follow();
    } });
    input.disabled = sending; inputs.set(n.name, input);
    return el("label", { className: "sized" }, n.name, input);
  }
  const told = () => {
    press();
    return [
      view ? measures : null,
      el("h3", { textContent: read.numbers.length ? "Its numbers" : "It has no named numbers" }),
      ...read.numbers.map(field),
      known() ? null : el("p", { textContent: `This page can't draw it yet: ${read.unknown.slice(0, 3).map((u) => `"${u.name}" ${u.why}`).join(", ")}${read.unknown.length > 3 ? `, and ${read.unknown.length - 3} more` : ""}. So its numbers are only told here. A chat can change them.` }),
      known() && !may ? el("p", { className: "quiet", textContent: "The design is shared with you to view, so its numbers can't be changed here." }) : null,
      known() && may && viewOnly ? el("p", { className: "quiet", textContent: "Its numbers are changed on a computer." }) : null,
      note, rest,
    ];
  };

  async function send() {
    values(); if (sending || wrong || !waits() || !draft.why.trim()) return;
    /* The very same is sent again when it is not known whether it was saved, under the same name, so nothing is entered twice. */
    sent ??= { save: newId("save"), file, saw, why: draft.why.trim(), numbers: Object.entries(draft.typed).map(([name, words]) => ({ name, was: number(name).words, now: `${plainWords(inIts(typedNumber(words, number(name).unit), number(name).unit))} ${number(name).unit}` })) };
    sending = true; status("Saving…"); changed();
    try {
      const out = await enter(sent); if (over) return;
      if (out.clash) { await renew(); sending = false; said = "The file was changed by somebody else meanwhile, so nothing was saved. Its numbers are here as they are now, with what you typed. Look, then save again."; }
      else { draft.typed = {}; draft.why = why.value = ""; await renew(); sending = false; said = (out.said ?? ["Saved."]).join(" "); }
      sent = undefined; changed(); await follow(); if (said && !wrong) status(said, "good");
    } catch (e) { sending = false; if (!e.unknown) sent = undefined; if (over) return; changed(); note.className = "bad"; note.replaceChildren(...trouble(e)); }
  }
  async function renew() {
    const now = await again(); fresh(); text = new TextDecoder().decode(now); saw = await markOf(now); read = readSteps(text);
    for (const name of Object.keys(draft.typed)) if (!number(name)?.typed || typedNumber(draft.typed[name], number(name).unit) === number(name).value) delete draft.typed[name];
  }

  try { await follow(); } catch (e) { engine.stop(); throw e; }
  return { get view() { return view; }, get unknown() { return !known(); }, told, unsaved: () => waits() > 0, close() { over = true; engine.stop(); view?.close(); if (!waits()) left.delete(file); } };
}
