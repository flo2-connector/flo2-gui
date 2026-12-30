/* A story to look at: the drawing in its two lines, and the words beside it. Nothing is changed or moved here, and nothing is known of
   where the story comes from: the page hands it over, with the places to put things in, its own colours and what it calls an event and a chapter.
   flo2.io's page shows a made-up one (story.js); a story's own site shows a person's.

   canvas, stage (what holds it), panel (the words beside it) and which (a <select>, for the parts of a long story) are elements.
   `event` and `chapter` are words that take an s; `happened` and `told` stand over the two lines, side by side on a phone, so they are short.
   `changed(part)` says that a person went on to another part. close() ends it. */
import { createDrawing } from "./drawing.js";
import { KINDS, MARKS, HAPPENED, TOLD, counted, drawingOf, firstPart, partsOf } from "./stories.js";
import { el, button, list } from "./elements.js";

export function showStory(story, { canvas, stage, panel, which, part, kinds = KINDS, back, look, viewOnly = false, event = "event", chapter = "chapter", happened = HAPPENED, told = TOLD, changed = () => {} }) {
  const words = { event, chapter, happened, told, back }, parts = partsOf(story, words);
  const known = new Set(parts.flatMap((p) => [p.id, ...(p.chapters ?? []).map((c) => c.id)]));
  let shown = null;
  const everyBox = (id) => shown.all.events.find((b) => b.id === id) ?? shown.all.chapters.find((b) => b.id === id);
  const boxOf = (id) => shown.top.boxes.find((b) => b.id === id);

  const drawing = createDrawing(canvas, {
    kinds, nameOf: (b) => b.name, wireName: () => "", viewOnly, look,
    onPick: tell, onOpen() {}, onMoved() {}, onBlank() {}, onDelete() {}, onJoin() {},
  });
  drawing.allow({ change: false, move: false });

  function pick(what) { drawing.pick(what); tell(what); }
  /* Something named in the words: picked where it is drawn, or else its part of the story is shown first. */
  function goTo(id, where) { if (!boxOf(id)) show(where, true); pick({ boxes: [id] }); }
  const partWith = (b) => (b.kind === "chapter" ? `chapter:${b.id}` : (() => { const w = shown.all.wires.find((x) => x.from === b.id); return w ? `chapter:${w.to}` : known.has("none") ? "none" : "all"; })());
  const toBox = (b, more = "") => button(b.name + more, () => goTo(b.id, partWith(b)));
  const toWire = (w, name) => button(name + goesBack(w), () => { if (!shown.top.wires.some((x) => x.id === w.id)) show(`chapter:${w.to}`, true); pick({ wire: w.id }); });
  const goesBack = (w) => (w.back ? " (goes back)" : "") + (w.dashed ? " (planned)" : "");
  const quiet = (textContent) => el("p", { className: "quiet", textContent });
  const read = (of) => (of?.length ? [el("h3", { textContent: "Read" }), list(of.map(({ name, href }) => el("a", { href, textContent: name })))] : null);

  function tell(what) {
    const wire = what?.wire && shown.top.wires.find((w) => w.id === what.wire), box = what?.boxes?.length === 1 && boxOf(what.boxes[0]);
    panel.replaceChildren(...(wire ? wirePanel(wire) : !box ? overview() : box.kind === "chapter" ? chapterPanel(box) : eventPanel(box)).flat(Infinity).filter(Boolean));
  }
  function overview() {
    const { top, all } = shown, events = top.boxes.filter((b) => b.kind !== "chapter"), chapters = top.boxes.filter((b) => b.kind === "chapter");
    const more = [all.events.length - events.length, all.chapters.length - chapters.length], loose = events.filter((e) => e.loose).length;
    const elsewhere = [more[0] ? counted(more[0], event) : "", more[1] ? counted(more[1], chapter) : ""].filter(Boolean).join(" and ");
    return [
      el("h2", { textContent: story.name }),
      story.about ? el("p", { className: "words", textContent: story.about }) : null,
      story.said ? el("p", { className: "words", textContent: story.said }) : null,
      elsewhere ? el("p", { textContent: `This is a part of the story. ${elsewhere} more ${more[0] + more[1] === 1 ? "is" : "are"} not shown here.` }) : null,
      quiet(`A wire goes from each ${event} to the ${chapter} that tells it. Where wires cross, the story is not told in the order it happened. An orange wire goes back in time.${all.wires.some((w) => w.dashed) ? " A dashed wire is only planned." : ""} ${viewOnly ? "Tap" : "Pick"} any ${event} or ${chapter} to see only its wires.`),
      loose ? quiet(`${counted(loose, event)} ${loose === 1 ? "has" : "have"} no place in time yet, and ${loose === 1 ? "stands" : "stand"} last.`) : null,
      el("h3", { textContent: happened }), events.length ? list(events.map((b) => toBox(b, b.kind === "untold" ? " (not told yet)" : ""))) : quiet("Nothing yet."),
      el("h3", { textContent: told }), chapters.length ? list(chapters.map((b) => toBox(b))) : quiet("Nothing yet."),
    ];
  }
  function eventPanel(b) {
    const all = shown.all.wires.filter((w) => w.from === b.id), now = all.filter((w) => !w.dashed), planned = all.filter((w) => w.dashed);
    const listed = (them) => list(them.map((w) => toWire(w, everyBox(w.to).name)));
    return [
      el("h2", { textContent: b.name }),
      quiet(b.loose ? [b.when, "No place in time yet"].filter(Boolean).join(". ") : b.when ?? ""),
      b.what ? el("p", { className: "words", textContent: b.what }) : null,
      now.length ? [el("h3", { textContent: now.length > 1 ? `Told ${now.length} times` : "Told in" }), listed(now)]
        : el("p", { textContent: b.elsewhere ? `Told, but in no ${chapter}.` : `No ${chapter} tells this yet.` }),
      planned.length ? [el("h3", { textContent: "Planned in" }), listed(planned)] : null,
      read(b.read), whole(),
    ];
  }
  function chapterPanel(b) {
    const tells = shown.all.wires.filter((w) => w.to === b.id);
    return [
      el("h2", { textContent: b.name }),
      b.arc?.name ? quiet(b.arc.name) : null,
      tells.length ? [el("h3", { textContent: "Tells, in this order" }), list(tells.map((w) => toWire(w, everyBox(w.from).name)))] : el("p", { textContent: `No ${event} yet.` }),
      read(b.read), whole(),
    ];
  }
  function wirePanel(w) {
    const from = everyBox(w.from), of = everyBox(w.to);
    return [
      el("h2", { textContent: `${from.name}, ${w.dashed ? "planned" : "told"} in ${of.name}` }),
      w.dashed ? el("p", { textContent: "Planned here, and not told here yet." }) : null,
      w.words ? el("p", { className: "words", textContent: w.words }) : null,
      w.back ? el("p", { textContent: `Goes back: something that happened later ${w.dashed ? "comes before it" : "has been told already"}.` }) : null,
      w.marked ? [el("h3", { textContent: w.marked[0].toUpperCase() + w.marked.slice(1) }), MARKS[w.marked.toLowerCase()] ? el("p", { textContent: MARKS[w.marked.toLowerCase()] }) : null] : null,
      list([toBox(from), toBox(of)]),
      whole(),
    ];
  }
  const whole = () => el("div", { className: "actions" }, button(shown.part === "all" ? "The whole story" : "All that is shown", () => pick(null)));

  /* Two rows where there is the width for them, or else two columns, as on a phone held upright. */
  function lay(again) {
    const down = stage.clientWidth >= 700;
    if (!stage.clientWidth || (down === shown.top.down && !again)) return;
    shown.top.down = down;
    const { picked } = drawing;
    drawing.lineUp(shown.top);
    drawing.open(shown.top);
    drawing.pick(again ? null : picked);
  }
  function show(next, byPerson = false) {
    shown = drawingOf(story, { part: known.has(next) ? next : firstPart(story), ...words });
    which.value = shown.part;
    lay(true);
    tell(null);
    if (byPerson) changed(shown.part);
  }
  which.replaceChildren(...parts.map((p) => (p.chapters?.length ? el("optgroup", { label: p.name }, el("option", { value: p.id, textContent: `All of ${p.name}` }), p.chapters.map((c) => el("option", { value: c.id, textContent: c.name }))) : el("option", { value: p.id, textContent: p.name }))));
  which.hidden = parts.length < 2;
  which.onchange = () => show(which.value, true);
  show(part);
  const sized = new ResizeObserver(() => lay(false));
  sized.observe(stage);
  return { drawing, show: (next) => show(next, true), get shown() { return shown; }, close() { sized.disconnect(); drawing.close(); } };
}
