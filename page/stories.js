/* Everything on the page that is about stories, as designs.js is for designs: the kinds of box, the words, and how a story becomes a
   drawing. Above, the events in the order they happened; below, the chapters in the order they are told; and each wire goes from an event
   to a chapter that tells it, so what is told out of order crosses (the two-row direction in the flo2-gui design, 2026-12-27). */
export const KINDS = {
  event: { label: "Event", shape: "square", color: "#2f5d52" },
  untold: { label: "Event not told yet", shape: "square", color: "#4a4d4b" },
  chapter: { label: "Chapter", shape: "square", color: "#3f5577" },
};
export const BACK = "#e0a15c"; // a wire that goes back in time
export const HAPPENED = "In the order it happened", TOLD = "In the order it is told";
/* What a mark on a wire means. */
export const MARKS = {
  planted: "Something is shown here that only matters later.",
  misdirection: "The reader is led to believe something that is not so.",
  reveal: "The reader learns what was really so.",
  payoff: "What was planted earlier comes to matter.",
};
const counted = (n, one) => `${n} ${n === 1 ? one : one + "s"}`;

/* Each wire says whether it goes `back`: something that happened after its event was told already, in this chapter or an earlier one. */
export function drawingOf({ name, about, events, chapters }) {
  let latest = -1;
  const wires = chapters.flatMap((c) => c.tells.map(({ event, mark }, i) => {
    const at = events.findIndex((e) => e.id === event), back = at < latest;
    latest = Math.max(latest, at);
    return { id: `${event}>${c.id}#${i}`, from: event, to: c.id, name: "", flow: "none", mark, back, ...(back ? { color: BACK } : {}) };
  }));
  const top = {
    boxes: [
      ...events.map((e) => ({ id: e.id, kind: wires.some((w) => w.from === e.id) ? "event" : "untold", name: e.name, when: e.when, what: e.what, text: `${e.when}. ${e.what}` })),
      ...chapters.map((c, i) => ({ id: c.id, kind: "chapter", name: `${i + 1}. ${c.name}`, text: `Tells ${counted(c.tells.length, "event")}.` })),
    ],
    wires,
    lines: [{ label: HAPPENED, ids: events.map((e) => e.id) }, { label: TOLD, ids: chapters.map((c) => c.id) }],
  };
  return { name, about, top };
}
