/* Everything on the page that is about stories, as designs.js is for designs: the kinds of box, the words, and how a story becomes a
   drawing. Above, the events in the order they happened; below, the chapters in the order they are told; and each wire goes from an event
   to a chapter that tells it, so what is told out of order crosses (the two-row direction in the flo2-gui design, 2026-12-27).
   docs/load-and-save.md says what a story is when it is handed to the page. */
export const KINDS = {
  event: { label: "Event", shape: "square", color: "#2f5d52" },
  untold: { label: "Event not told yet", shape: "square", color: "#4a4d4b" },
  chapter: { label: "Chapter", shape: "square", color: "#3f5577" },
};
export const BACK = "#e0a15c"; // a wire that goes back in time
export const HAPPENED = "In the order it happened", TOLD = "In the order it is told";
/* What a mark on a wire means. A story may use words of its own, and those are only shown. */
export const MARKS = {
  planted: "Something is shown here that only matters later.",
  misdirection: "The reader is led to believe something that is not so.",
  reveal: "The reader learns what was really so.",
  payoff: "What was planted earlier comes to matter.",
};
export const counted = (n, one) => `${n} ${n === 1 ? one : one + "s"}`;
const LONG = 24; // boxes in a row: about two windows of them, side by side and large enough to read
const plain = (word) => word.replaceAll("_", " ").trim(); // a story's own word for a mark may be written with them
const short = (text) => (text.length > 22 ? text.slice(0, 21).trimEnd() + "…" : text);

/* The whole story as boxes and wires. Each wire says whether it goes `back`: something that happened after its event was told already, in
   this chapter or an earlier one. An event with no place in time (`loose`) goes neither back nor on. A wire that is only `planned` is dashed. */
function wholeOf({ events, chapters }, { back: color = BACK, event: thing = "event", chapter = "chapter" } = {}) {
  let latest = -1;
  const place = new Map(events.map((e, i) => [e.id, e.loose ? -1 : i])), told = new Set(), named = new Map(events.map((e) => [e.id, e]));
  const wires = chapters.flatMap((c) => c.tells.map(({ event, mark, planned, words }, i) => {
    const at = place.get(event), back = at >= 0 && at < latest;
    latest = Math.max(latest, at);
    if (!planned) told.add(event);
    return { id: `${event}>${c.id}#${i}`, from: event, to: c.id, name: "", flow: "none", back, ...(mark ? { mark: short(plain(mark)), marked: plain(mark) } : {}), ...(planned ? { dashed: true } : {}), ...(words ? { words } : {}), ...(back ? { color } : {}) };
  }));
  const text = ({ when, what }) => [when, what].filter(Boolean).map((t) => t.replace(/\.$/, "") + ".").join(" ");
  const tells = (c) => {
    const all = wires.filter((w) => w.to === c.id), planned = all.filter((w) => w.dashed).length, now = all.length - planned;
    return all.length === 0 ? `No ${thing} yet.` : [now ? `${counted(now, thing)}.` : "", planned ? `${counted(planned, thing)} planned.` : ""].filter(Boolean).join(" ");
  };
  return {
    events: events.map((e) => ({ id: e.id, kind: told.has(e.id) || e.elsewhere ? "event" : "untold", name: e.name, when: e.when, what: e.what, text: text(e), ...(e.loose ? { loose: true } : {}), ...(e.elsewhere ? { elsewhere: e.elsewhere } : {}), ...(e.read ? { read: e.read } : {}) })),
    chapters: chapters.map((c, i) => ({ id: c.id, kind: "chapter", name: `${i + 1}. ${c.name || `A ${chapter} with no name yet`}`, arc: c.arc, text: tells(c), read: c.read ?? [] })),
    wires,
  };
}

/* What part of a story can be shown by itself: the whole, an arc, a chapter, and the events no chapter tells or plans. A short story of
   one arc is shown whole and nothing else. */
export function partsOf({ events, chapters }, { chapter = "chapter" } = {}) {
  const parts = [{ id: "all", name: "The whole story" }], arcs = [];
  for (const [i, c] of chapters.entries()) {
    const arc = c.arc ?? { id: "", name: "" };
    if (arcs.at(-1)?.id !== arc.id) arcs.push({ id: arc.id, name: arc.name || "An arc with no name yet", chapters: [] });
    arcs.at(-1).chapters.push({ id: `chapter:${c.id}`, name: `${i + 1}. ${c.name || `A ${chapter} with no name yet`}` });
  }
  for (const a of arcs) parts.push({ id: `arc:${a.id}`, name: a.name, chapters: a.chapters });
  const wired = new Set(chapters.flatMap((c) => c.tells.map((t) => t.event)));
  if (chapters.length && events.some((e) => !wired.has(e.id))) parts.push({ id: "none", name: `In no ${chapter}` });
  return arcs.length < 2 && Math.max(events.length, chapters.length) <= LONG ? parts.slice(0, 1) : parts;
}

/* The chapters and events of one part, by id. */
function within(whole, part) {
  if (part === "all") return whole;
  const [kind, id] = [part.slice(0, part.indexOf(":")), part.slice(part.indexOf(":") + 1)];
  if (part === "none") { const wired = new Set(whole.wires.map((w) => w.from)); return { events: whole.events.filter((e) => !wired.has(e.id)), chapters: [], wires: [] }; }
  const chapters = whole.chapters.filter((c) => (kind === "arc" ? (c.arc?.id ?? "") === id : c.id === id)), ids = new Set(chapters.map((c) => c.id));
  const wires = whole.wires.filter((w) => ids.has(w.to)), told = new Set(wires.map((w) => w.from));
  return { events: whole.events.filter((e) => told.has(e.id)), chapters, wires };
}

/* Which part to begin with: all of it where that can be read, or else the first arc that tells something, or its first chapter that does. */
export function firstPart(story) {
  const whole = wholeOf(story), long = ({ events, chapters }) => Math.max(events.length, chapters.length) > LONG;
  if (!long(whole)) return "all";
  const tells = (id) => within(whole, id).wires.length;
  const arc = partsOf(story).find((p) => p.chapters && tells(p.id));
  if (!arc) return "all";
  return long(within(whole, arc.id)) ? arc.chapters.find((c) => tells(c.id)).id : arc.id;
}

/* A story, or a part of it, as a level for drawing.js. `all` is the whole of it, for what is said beside the drawing. */
export function drawingOf(story, { part = "all", ...words } = {}) {
  const all = wholeOf(story, words), { events, chapters, wires } = within(all, part);
  const top = {
    boxes: [...events, ...chapters].map((b) => ({ ...b })), wires,
    lines: [{ label: words.happened ?? HAPPENED, ids: events.map((e) => e.id) }, { label: words.told ?? TOLD, ids: chapters.map((c) => c.id) }],
  };
  return { name: story.name, about: story.about, part, top, all };
}
