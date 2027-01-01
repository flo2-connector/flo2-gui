/* A story changed on its picture: chapters moved, renamed, added and taken out, events added, renamed, put in time and taken out, and what
   each chapter is to tell. story-view.js draws it, story-changes.js knows what a change is, and this is what a person does and is told.
   Like them it asks nothing of any address: where a story is read from and saved to is the site's, handed over as `place`
   (docs/load-and-save.md, "A story to change").

   NOTHING IS SAVED UNTIL THE PERSON SAYS SO, and then all of it or none. Until then it is kept with `place.draft`, so closing the page loses
   nothing. WHILE IT IS NOT KNOWN WHETHER A SAVE ARRIVED nothing else can be done but send that very save again: its site makes it once.

   changeStory(story, places) takes showStory's places and `tools`, the element its buttons stand in. */
import { showStory } from "./story-view.js";
import { MARKS, counted } from "./stories.js";
import { el, button, list } from "./elements.js";
import * as has from "./story-changes.js";

const MOST_UNDO = 200, MOST_CHANGES = 500, WORDS_MOST = 2000;
const text = (x) => JSON.stringify(x), upper = (t) => t[0].toUpperCase() + t.slice(1);

export function changeStory(first, { place, tools, rule, done = () => {}, event = "event", chapter = "chapter", ...places }) {
  let base = first, now = structuredClone(first), last = text(now), view, own;
  const past = [], future = [];
  /* mode: "change", or one in which nothing can be changed: "saving"; "unknown", whether the last save arrived; "asking", which of two
     stands; "alike", whether a new event is one the story has; "behind", saved, but what is there now could not be read. */
  let mode = "change", sent = null, asks = null, alike = null, notes = [], said = [], trouble = null, notKept = "";
  const troubles = new Map(); // what the site said of a thing that could not be saved, by its id

  const its = (id) => has.chapterOf(now, id) ?? has.eventOf(now, id);
  const nameOf = (id) => { const x = its(id) ?? has.chapterOf(base, id) ?? has.eventOf(base, id); return x?.name?.trim() ? `“${x.name.trim()}”` : has.chapterOf(now, id) ? `a ${chapter} with no name yet` : `an ${event} with no name yet`; };
  const p = (textContent, className = "") => el("p", { textContent, className }), quiet = (t) => p(t, "quiet");
  const actions = (...them) => el("div", { className: "actions" }, them);
  const waiting = () => has.changesBetween(base, now), count = () => has.howMany(waiting());

  /* ---- keeping it, and undo ---- */
  function keep() {
    if (mode === "asking") return; // until it is said which stands, what was kept before is what they changed
    try {
      const changes = waiting();
      place.draft.write(sent ? { changes: sent.changed, sent } : has.howMany(changes) ? { changes } : null);
      notKept = "";
    } catch (e) { notKept = `Not kept in this browser: ${e.name === "QuotaExceededError" ? "it has no room left for it" : e.message}. Save before you close this page.`; }
  }
  /* One step for undo. A run of typing is one step: this is called when the field is left. */
  function step() {
    const is = text(now);
    if (is === last) return;
    past.push(last); if (past.length > MOST_UNDO) past.shift();
    future.length = 0; last = is;
  }
  function changed() { said = []; trouble = null; step(); keep(); show(); }
  function travel(back) {
    if (mode !== "change") return;
    step(); // whatever is being typed now
    const [from, to] = back ? [past, future] : [future, past];
    if (!from.length) return;
    to.push(last); last = from.pop(); now = JSON.parse(last);
    troubles.clear(); keep(); show();
  }
  function forgetSteps() { past.length = future.length = 0; last = text(now); }

  /* ---- what is on the page ---- */
  const undo = button("Undo", () => travel(true)), redo = button("Redo", () => travel(false)), save = button("Save changes", () => send(), { className: "main" }), stop = button("Stop changing", () => { step(); keep(); done(); });
  const told = el("p", { className: "quiet" });
  told.setAttribute("role", "status");
  tools.replaceChildren(undo, redo, save, stop, told);
  /* Only when the words are others: Safari sends no click for a button whose words are written again while it is being pressed. */
  const words = (node, t) => { if (node.textContent !== t) node.textContent = t; };
  function buttons() {
    const n = mode === "asking" ? 0 : count();
    undo.disabled = mode !== "change" || !(past.length || text(now) !== last); redo.disabled = mode !== "change" || !future.length;
    save.disabled = mode !== "change" || !n;
    stop.disabled = mode === "saving";
    words(save, mode === "saving" ? "Saving…" : "Save changes");
    words(told, notKept || (mode === "saving" ? "" : mode === "unknown" ? "Your last save may not have arrived" : mode === "asking" ? "Not saved: say which stands" : mode === "alike" ? "Not saved: say which event it is" : n ? `${counted(n, "change")} not saved yet. ${n === 1 ? "It is" : "They are"} kept in this browser.` : "Nothing to save"));
  }
  /* The drawing and the words again, and the field or button a person was at is the one they are at still. */
  function show() {
    const at = document.activeElement?.id;
    buttons();
    view.refresh(now);
    if (at?.startsWith("change-")) focusOn(at);
  }
  function focusOn(id) {
    const node = document.getElementById(id);
    if (!node) return;
    (node.disabled ? node.parentElement.querySelector("button:not(:disabled)") : node)?.focus({ preventScroll: true });
  }
  const goTo = (id) => own.goTo(id, partWith(id));
  function partWith(id) {
    if (has.chapterOf(now, id)) return `chapter:${id}`;
    const c = now.chapters.find((x) => x.tells.some((t) => t.event === id));
    return c ? `chapter:${c.id}` : "none";
  }

  /* ---- fields ---- */
  const field = (label, control) => el("label", {}, label, control);
  function nameField(thing, of) {
    const input = el("input", {
      id: "change-name", type: "text", maxLength: has.NAME_MOST, value: of.name ?? "", autocomplete: "off",
      oninput() { has.setName(now, of.id, input.value); delete its(of.id).another; troubles.delete(of.id); keep(); own.renamed(of.id); buttons(); },
      onchange() { step(); buttons(); }, // the words beside it are not written again: a press on one of them may have led here
      onkeydown(e) { if (e.key === "Enter") input.blur(); },
    });
    return [field(`Name of this ${thing}`, input), rule ? p(rule, "quiet rule") : null];
  }
  /* options: [[value, words], ...] */
  const choice = (id, label, options, value, choose) => {
    const s = el("select", { id }, options.map(([v, t]) => el("option", { value: v, textContent: t })));
    s.value = value; s.onchange = () => choose(s.value);
    return field(label, s);
  };
  const wrong = (id) => (troubles.get(id) ?? []).map((t) => p(t, "bad"));
  const arcName = (a) => a.name || "An arc with no name yet";

  function chapterPanel({ id }) {
    const c = has.chapterOf(now, id), isTold = c.read?.length > 0, listed = new Set(c.list.map((x) => x.event)), here = c.tells.filter((t) => !t.planned).map((t) => t.event);
    const put = (to) => { has.putChapter(now, id, to.arc, to.after); changed(); }, [before, after] = [-1, 1].map((n) => has.beside(now, id, n));
    const rows = c.list.map(({ event: e, words: w, mark }, i) => {
      const swap = (j) => { has.setList(now, id, c.list.toSpliced(i, 1).toSpliced(j, 0, c.list[i])); changed(); focusOn(`change-${j < i ? "up" : "down"}-${j}`); };
      return el("li", {}, button(has.eventOf(now, e).name || `An ${event} with no name yet`, () => own.pick({ wire: wireOf(id, e) }), { id: `change-row-${i}`, className: "row-name" }),
        mark || w ? p([mark && upper(mark.replaceAll("_", " ")), w].filter(Boolean).join(": "), "quiet") : null,
        el("div", { className: "small" }, button("Up", () => swap(i - 1), { id: `change-up-${i}`, disabled: !i, ariaLabel: `Move ${nameOf(e)} up` }), button("Down", () => swap(i + 1), { id: `change-down-${i}`, disabled: i === c.list.length - 1, ariaLabel: `Move ${nameOf(e)} down` }),
          button("Take out", () => { unlist(id, e); }, { id: `change-out-${i}`, ariaLabel: `Take ${nameOf(e)} out of this list` })));
    });
    const others = now.events.filter((e) => !listed.has(e.id));
    return [
      el("h2", { textContent: `A ${chapter}` }), wrong(id), nameField(chapter, c),
      now.arcs.length > 1 ? choice("change-arc", "In the arc", now.arcs.map((a) => [a.id, arcName(a)]), c.arc.id, (arc) => put({ arc, after: has.orderOf(now).find((a) => a.arc === arc).chapters.at(-1) ?? null })) : null,
      actions(button("Earlier", () => put(before), { id: "change-earlier", disabled: !before }), button("Later", () => put(after), { id: "change-later", disabled: !after })),
      quiet(`You can also drag it along its row. What is told in it goes with it.`),
      here.length ? [el("h3", { textContent: "Told in it already" }), list(here.map((e) => button(has.eventOf(now, e)?.name ?? "", () => own.pick({ wire: wireOf(id, e) })))), quiet("What was told is not changed here. To move it, ask your chat.")] : null,
      el("h3", { textContent: "What it is to tell, in order" }),
      rows.length ? el("ol", { className: "list rows" }, rows) : quiet("Nothing yet."),
      c.list.length < has.LIST_MOST ? choice("change-add", `Put in an ${event}`, [["", "Choose one…"], ["new", `A new ${event}`], ...others.map((e) => [e.id, e.name || `An ${event} with no name yet`])], "", (e) => { const isNew = e === "new", it = isNew ? has.addEvent(now) : e; enlist(it, id); if (isNew) { goTo(it); focusOn("change-name"); } }) : quiet(`At most ${has.LIST_MOST} stand in one list.`),
      quiet(`You can also draw a wire to it from any ${event}.`),
      own.read(c.read),
      actions(button(`Add a ${chapter} after it`, () => addChapter(c.arc.id, id)), isTold ? null : button(`Take this ${chapter} out`, () => remove({ boxes: [id] }))),
      isTold ? quiet(`Something is told in it, so it stays. To take it out, ask your chat to move what is told in it to another ${chapter} first.`) : null,
      own.whole(),
    ];
  }
  const wireOf = (c, e) => own.shown.all.wires.find((w) => w.to === c && w.from === e)?.id;
  function unlist(c, e) { has.setList(now, c, has.chapterOf(now, c).list.filter((x) => x.event !== e)); changed(); }

  function eventPanel({ id }) {
    const e = has.eventOf(now, id), wires = own.shown.all.wires.filter((w) => w.from === id), isTold = has.isTold(now, id);
    const free = now.chapters.filter((c) => !c.list.some((x) => x.event === id) && c.list.length < has.LIST_MOST), names = new Map(own.shown.all.chapters.map((b) => [b.id, b.name]));
    const periods = now.periods.map((x) => [x.name, x.name]), there = !e.when || now.periods.some((x) => x.name === e.when);
    return [
      el("h2", { textContent: `An ${event}` }), wrong(id), nameField(event, e),
      e.whenTold ? [quiet(e.when ?? ""), quiet("What was told says when this happened. To change that, ask your chat.")]
        : periods.length || !there ? choice("change-when", "When it happened", [["", "No time yet"], ...(there ? [] : [[e.when, e.when]]), ...periods], e.when ?? "", (when) => { has.placeEvent(now, id, when); changed(); })
          : quiet("This story has no periods yet to put it in. Ask your chat to set them up."),
      e.what ? p(e.what, "words") : null,
      wires.length ? [el("h3", { textContent: `In these ${chapter}s` }), list(wires.map((w) => own.toWire(w, names.get(w.to))))] : quiet(e.elsewhere ? `Told, but in no ${chapter}.` : `No ${chapter} tells this yet.`),
      free.length ? choice("change-into", `Put it in a ${chapter}`, [["", "Choose one…"], ...free.map((c) => [c.id, names.get(c.id)])], "", (c) => enlist(id, c)) : null,
      own.read(e.read),
      isTold ? quiet(`It is told already, so it stays.`) : actions(button(`Take this ${event} out`, () => remove({ boxes: [id] }))),
      own.whole(),
    ];
  }

  function wirePanel(w) {
    const c = has.chapterOf(now, w.to), at = c.list.findIndex((x) => x.event === w.from), one = c.list[at];
    if (!one) return [...own.wirePanel(w).slice(0, -1), quiet("What was told is not changed here. To tell it somewhere else, ask your chat."), actions(button("Say what telling it here does", () => join(w.from, w.to))), own.whole()];
    const set = (more) => { has.setList(now, c.id, c.list.map((x, i) => (i === at ? { ...x, ...more } : x))); };
    const used = [...new Set(now.chapters.flatMap((x) => [...x.list, ...x.tells].map((t) => t.mark)).filter(Boolean))].filter((m) => !(m.toLowerCase() in MARKS)), known = Object.keys(MARKS).find((m) => m === one.mark?.toLowerCase());
    const about = known ? quiet(MARKS[known]) : null;
    const typed = el("input", { id: "change-own-mark", type: "text", maxLength: 60, value: "", autocomplete: "off", onchange() { if (typed.value.trim()) { set({ mark: typed.value }); changed(); } }, onkeydown(e) { if (e.key === "Enter") typed.blur(); } }), its_ = field("Your own word", typed);
    its_.hidden = true;
    const note = el("textarea", { id: "change-words", rows: 3, maxLength: WORDS_MOST, value: one.words ?? "", oninput() { set({ words: note.value }); keep(); buttons(); }, onchange() { step(); buttons(); } });
    return [
      el("h2", { textContent: `${own.everyBox(w.from).name}, in ${own.everyBox(w.to).name}` }), wrong(c.id),
      w.dashed ? quiet("Planned here, and not told here yet.") : quiet("It was told here. What was told is not changed; what you say of it here is."),
      field("What of it is told here, in a few words", note), rule ? p(rule, "quiet rule") : null,
      choice("change-mark", "What telling it here does", [["", "Nothing said"], ...Object.keys(MARKS).map((m) => [m, upper(m)]), ...used.map((m) => [m, upper(m.replaceAll("_", " "))]), ["\n", "A word of your own…"]], known ?? one.mark ?? "", (m) => {
        its_.hidden = m !== "\n";
        if (m === "\n") typed.focus(); else { set({ mark: m }); changed(); }
      }), about, its_,
      list([own.toBox(own.everyBox(w.from)), own.toBox(own.everyBox(w.to))]),
      actions(button(w.dashed ? "Take it out of this " + chapter : "Take out what is said of it", () => remove({ wire: w.id }))),
      own.whole(),
    ];
  }

  function overview() {
    const lines = has.inWords(base, now, { event, chapter }), wrongs = [...troubles].filter(([id]) => !its(id));
    const { top, all } = own.shown, chapters = top.boxes.filter((b) => b.kind === "chapter"), events = top.boxes.filter((b) => b.kind !== "chapter"), more = all.chapters.length + all.events.length - top.boxes.length;
    return [
      el("h2", { textContent: now.name }),
      said.map((t) => p(t, "words note")), trouble ? troubled() : null, notes.length ? [el("h3", { textContent: "Not all of it could be put back" }), el("ul", {}, notes.map((n) => el("li", { textContent: noted(n) })))] : null,
      [...troubles].filter(([id]) => its(id)).map(([id, all]) => [button(upper(nameOf(id)), () => goTo(id)), all.map((t) => p(t, "bad"))]),
      wrongs.map(([id, all]) => [all.map((t) => p(t, "bad")), id ? actions(button(`Put ${nameOf(id)} back`, () => { has.putBack(now, base, id); troubles.delete(id); changed(); goTo(id); })) : null]),
      now.said ? p(now.said, "words") : null,
      quiet(`Pick a ${chapter} or an ${event} to change it. Drag a ${chapter} to move it, and draw a wire from an ${event} to a ${chapter} that is to tell it. Nothing is saved until you press Save changes.`),
      actions(button(`Add a ${chapter}`, () => addChapter()), button(`Add an ${event}`, () => { const id = has.addEvent(now); changed(); goTo(id); focusOn("change-name"); })),
      more ? quiet("This is a part of the story. The rest is chosen above the picture.") : null,
      lines.length ? [el("h3", { textContent: "What you changed" }), el("ul", { className: "list" }, lines.map(({ id, words: t }) => el("li", {}, id && its(id) ? button(t, () => goTo(id)) : p(t)))), actions(button("Take all of it back", () => { now = structuredClone(base); troubles.clear(); notes = []; trouble = null; changed(); }))] : null,
      el("h3", { textContent: `${upper(chapter)}s` }), chapters.length ? list(chapters.map((b) => own.toBox(b))) : quiet("Nothing yet."),
      el("h3", { textContent: `${upper(event)}s` }), events.length ? list(events.map((b) => own.toBox(b, b.kind === "untold" ? " (not told yet)" : ""))) : quiet("Nothing yet."),
    ];
  }
  const noted = ({ name, is, yours }) => {
    const it = name ? `“${name}”` : "Something you changed";
    return is === "gone" ? `${it} is no longer in the story, so what you changed of it is left out.` : is === "told" ? `${it} was told meanwhile, so it stays.` : is === "placed" ? `What was told says now when ${it} happened, so that stands.` : `${it} has no time yet: “${yours}” is no longer one of the story’s periods.`;
  };
  const troubled = () => [el("h3", { textContent: "Not saved" }), p(trouble.message, "bad"), trouble.act ? actions(button(trouble.act.words, trouble.act.does)) : null];

  /* ---- what a person does to the drawing ---- */
  function addChapter(arc = now.arcs.find((a) => own.shown.part === `arc:${a.id}`)?.id ?? now.chapters.at(-1)?.arc.id ?? now.arcs[0]?.id, after) {
    if (!arc) { said = [`A ${chapter} stands in an arc, and this story has none yet. Ask your chat to lay out the first one.`]; own.pick(null); return; }
    const id = has.addChapter(now, arc, after ?? has.orderOf(now).find((a) => a.arc === arc).chapters.at(-1) ?? null);
    changed(); goTo(id); focusOn("change-name");
  }
  function enlist(e, c) {
    const { list: is } = has.chapterOf(now, c);
    if (is.some((x) => x.event === e) || is.length >= has.LIST_MOST) return;
    has.setList(now, c, [...is, { event: e }]); changed();
  }
  function join(e, c) { enlist(e, c); const w = wireOf(c, e); if (own.shown.top.wires.some((x) => x.id === w)) own.pick({ wire: w }); }
  /* What cannot be taken out here is said beside it. */
  function remove(what) {
    if (mode !== "change" || !what) return;
    if (what.wire) {
      const w = own.shown.top.wires.find((x) => x.id === what.wire);
      if (has.chapterOf(now, w.to).list.some((x) => x.event === w.from)) { unlist(w.to, w.from); goTo(w.to); }
      return;
    }
    const goes = what.boxes.filter((id) => (has.chapterOf(now, id) ? !has.chapterOf(now, id).read?.length : !has.isTold(now, id)));
    for (const id of goes) { if (has.chapterOf(now, id)) has.takeOutChapter(now, id); else has.takeOutEvent(now, id); troubles.delete(id); }
    if (goes.length) changed();
  }
  function moved(ids, shown) {
    if (mode !== "change" || !ids.length) return false;
    has.dropped(now, ids, shown);
    if (text(now) === last) return false;
    changed();
    return true;
  }

  /* ---- saving ---- */
  /* What cannot be saved, seen before it is sent: a thing with no name. */
  function nameless() {
    const { chapters, events } = waiting(), one = [...chapters.add, ...events.add, ...chapters.names.map((x) => ({ ...x, name: x.now })), ...events.names.map((x) => ({ ...x, name: x.now }))].find((x) => !x.name);
    if (one) { troubles.set(one.id, ["Give it a name first."]); goTo(one.id); focusOn("change-name"); }
    return !!one;
  }
  async function send() {
    if (mode !== "change" && mode !== "unknown") return;
    if (mode === "change") {
      step();
      if (!count() || nameless()) return;
      const all = has.toSend(base, now);
      if (all.changes.length > MOST_CHANGES) { trouble = new Error(`At most ${MOST_CHANGES} changes are saved at once, and these are ${all.changes.length}. Take some back with Undo, save, and go on from there.`); own.pick(null); return; }
      sent = { once: [...crypto.getRandomValues(new Uint8Array(12))].map((n) => n.toString(16).padStart(2, "0")).join(""), ...all, changed: waiting(), words: has.inWords(base, now, { event, chapter }).map((x) => x.words) };
    }
    const again = mode === "unknown";
    mode = "saving"; trouble = null; said = []; notes = []; troubles.clear();
    keep(); // if this page is closed before the answer comes, the next one knows
    own.drawing.pick(null); show();
    let answer;
    try { answer = await place.save({ once: sent.once, changes: sent.changes, seen: sent.seen }); } catch (e) {
      trouble = e;
      if (e.unknown || again) mode = "unknown"; // a refusal at the door says nothing of the save before it
      else { mode = "change"; sent = null; }
      keep(); show(); return;
    }
    if (answer.saved) { await saved(answer); return; }
    const { changed: changes, of } = sent;
    sent = null;
    /* It may be refused for what somebody else did meanwhile, such as taking out an event that is only named in a list here. */
    if (answer.behind || !(await place.read().then((is) => text(is) === text(base), () => true))) { await putOnto(changes); return; }
    if (again) { const put = has.putOnto(base, changes); now = put.story; notes = put.notes; forgetSteps(); }
    for (const { change, words: t } of answer.problems ?? []) { const id = of[change] ?? ""; troubles.set(id, [...(troubles.get(id) ?? []), t]); }
    trouble = answer.problems?.length ? { message: "Nothing was saved, since not all of it could be." } : { message: answer.error ?? "Nothing was saved." };
    alike = answer.alike?.length ? answer.alike.map((x) => ({ ...x, id: of[x.change] })) : null;
    for (const { id } of alike ?? []) troubles.delete(id); // that is asked, and not only said
    mode = alike ? "alike" : "change";
    keep(); show();
  }
  async function saved(answer) {
    sent = null; now = base; keep(); // nothing of it waits any more, whatever comes next
    try { base = await place.read(); } catch (e) { mode = "behind"; trouble = e; show(); return; }
    now = structuredClone(base); forgetSteps(); mode = "change"; trouble = null;
    said = ["Saved. Your next chat is told what you changed.", ...(answer.said ?? [])];
    show(); own.pick(null);
  }
  /* The story moved on since it was read: what was changed here is put onto it as it is now. Nothing of either is lost, and where both
     changed the same thing, the person says which stands. */
  async function putOnto(changes) {
    try { place.draft.write({ changes }); } catch { /* keep() says so */ }
    try { base = await place.read(); } catch (e) { mode = "behind"; trouble = e; put = changes; show(); return; }
    const all = has.putOnto(base, changes);
    now = all.story; notes = all.notes; forgetSteps();
    asks = all.asks.length ? all.asks : null; mode = asks ? "asking" : "change";
    said = asks ? [] : !count() ? ["Somebody, or a chat, changed this story meanwhile. This is how it is now, and nothing of yours is left to save."] : ["Nothing is saved yet: somebody, or a chat, changed this story meanwhile. This is how it is now, with your changes in it. Look at it, and press Save changes again."];
    trouble = null;
    keep(); view.refresh(now); own.pick(null); buttons();
  }
  let put = null;
  async function readAgain() {
    if (put) { const changes = put; put = null; mode = "saving"; await putOnto(changes); return; }
    mode = "saving"; show();
    await saved({});
  }

  /* ---- what stands beside the drawing while nothing can be changed ---- */
  const shut = {
    saving: () => [el("h2", { textContent: "Saving…" })],
    unknown: () => [
      el("h2", { textContent: "Not known to be saved" }), p(trouble ? `${trouble.message} Your last save may have arrived, or it may not.` : "This page was closed before your last save was answered. It may have arrived, or it may not."),
      p("Press the button to send that same save again. It is made once, however often it is sent."),
      actions(button("Send it again", () => send(), { className: "main" }), trouble?.act ? button(trouble.act.words, trouble.act.does) : null),
      el("h3", { textContent: "What you changed" }), el("ul", {}, sent.words.map((t) => el("li", { textContent: t }))),
    ],
    behind: () => [el("h2", { textContent: put ? "Nothing is saved yet" : "Saved" }), p(`${put ? "Somebody changed this story meanwhile, and how it is now could not be read." : "It is saved, but how the story is now could not be read."} ${trouble.message}`), actions(button("Try again", readAgain, { className: "main" }), trouble.act ? button(trouble.act.words, trouble.act.does) : null)],
    asking() {
      const go = button("Save changes", settle, { className: "main", disabled: asks.some((a) => a.mine === undefined) });
      const which = (a, mine, label, what) => el("label", { className: "stands" }, el("input", { type: "radio", name: `stands-${asks.indexOf(a)}`, checked: a.mine === mine, onchange() { a.mine = mine; go.disabled = asks.some((x) => x.mine === undefined); } }), label, what);
      return [
        el("h2", { textContent: "Changed elsewhere meanwhile" }), p("Somebody, or a chat, changed the same thing since you opened this story. Nothing is saved yet. Say which stands."),
        notes.length ? el("ul", {}, notes.map((n) => el("li", { textContent: noted(n) }))) : null,
        ...asks.map((a) => el("div", { className: "one" }, el("h3", { textContent: { name: `The name of ${nameOf(a.id)}`, when: `When ${nameOf(a.id)} happened`, list: `What ${nameOf(a.id)} is to tell`, order: `The order of the ${chapter}s` }[a.is] }), which(a, true, "Yours", asIs(a, a.yours)), which(a, false, "In the story now", asIs(a, a.now)))),
        actions(go),
      ];
    },
    alike() {
      return [
        el("h2", { textContent: "Is it one the story has?" }), p("Nothing is saved yet."),
        ...alike.map((x) => el("div", { className: "one" }, p(`“${x.name}” is like an ${event} this story has already.`),
          actions(x.events.map((e) => button(`It is “${e.name}”`, () => itIs(x, e.id))), button(`It is another ${event}`, () => itIs(x, null))))),
        actions(button("Go back", () => { alike = null; mode = "change"; trouble = null; show(); own.pick(null); })),
      ];
    },
  };
  /* One of the two, as words: a list or an order as the rows of it. */
  function asIs({ is }, what) {
    if (is === "name" || is === "when") return p(what || (is === "when" ? "No time" : "No name"), "said");
    if (is === "list") return what.length ? el("ol", { className: "said" }, what.map((x) => el("li", { textContent: [nameOf(x.event).replace(/^“|”$/g, ""), [x.mark, x.words].filter(Boolean).join(": ")].filter(Boolean).join(" – ") }))) : p("Nothing", "said");
    return el("div", { className: "said" }, what.map((a) => [now.arcs.length > 1 ? p(arcName(now.arcs.find((x) => x.id === a.arc))) : null, el("ol", {}, a.chapters.map((c) => el("li", { textContent: nameOf(c).replace(/^“|”$/g, "") })))]));
  }
  function settle() {
    for (const a of asks) if (a.mine) has.letStand(now, a);
    asks = null; mode = "change"; forgetSteps(); keep(); show();
    if (count()) send(); else { said = ["What is in the story now stands, and nothing is left to save."]; own.pick(null); }
  }
  function itIs(x, other) {
    let kept = null;
    if (!other) its(x.id).another = true;
    else if (has.isNew(x.id)) has.useInstead(now, x.id, other);
    else { has.setName(now, x.id, has.eventOf(base, x.id).name); kept = `“${its(x.id).name}” keeps its name: the story has both, and to make one ${event} of two, ask your chat.`; }
    alike = alike.filter((y) => y !== x);
    if (alike.length) { step(); keep(); show(); return; }
    alike = null; mode = "change"; trouble = null; changed();
    if (kept) said = [kept];
    if (count() && !kept) send(); else own.pick(null);
  }

  const locked = () => mode !== "change", or = (panel) => (what) => (locked() ? null : panel(what));
  view = showStory(now, {
    ...places, event, chapter,
    hand: (theirs) => { own = theirs; return { locked, overview: () => (locked() ? shut[mode]() : overview()), event: or(eventPanel), chapter: or(chapterPanel), wire: or(wirePanel), join(e, c) { if (!locked() && has.eventOf(now, e) && has.chapterOf(now, c)) join(e, c); }, moved, remove }; },
  });
  const keys = (e) => {
    const key = e.key.toLowerCase();
    if (!(e.ctrlKey || e.metaKey) || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || !["z", "y"].includes(key)) return;
    e.preventDefault(); travel(key === "z" && !e.shiftKey);
  };
  document.addEventListener("keydown", keys);
  buttons();

  /* What was not saved when this story was last open here. */
  const left = place.draft.read();
  if (left?.sent) { sent = left.sent; mode = "unknown"; show(); own.pick(null); } else if (left?.changes) {
    const all = has.putOnto(base, left.changes);
    now = all.story; notes = all.notes; asks = all.asks.length ? all.asks : null; mode = asks ? "asking" : "change"; forgetSteps();
    if (!asks) said = ["What you had not saved is here again."];
    show(); own.pick(null);
  }
  return {
    get drawing() { return view.drawing; }, get shown() { return view.shown; }, get story() { return now; }, get mode() { return mode; },
    close() { document.removeEventListener("keydown", keys); tools.replaceChildren(); view.close(); },
  };
}
