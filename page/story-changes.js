/* What a person changes in a story: its chapters moved, renamed, added and taken out, its events added, renamed, put in time and taken out,
   and what each chapter is to tell. Nothing here draws or asks anything, and nothing told is ever changed.

   A story is as docs/load-and-save.md says, "A story to change": beside what is looked at, `arcs`, `periods` and `order`, and on each chapter
   its `list`. What is changed is worked out from two of them, the one that is saved and the one on the page, so what was undone, or came
   back to what it was, is no change. */
export const NAME_MOST = 200, LIST_MOST = 100;
const copy = (x) => structuredClone(x), same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
let made = 0;
const newId = () => `new-${Date.now().toString(36)}-${(made += 1)}`;
export const isNew = (id) => id.startsWith("new-");

const by = (them, id) => them.find((x) => x.id === id);
export const chapterOf = (story, id) => by(story.chapters, id);
export const eventOf = (story, id) => by(story.events, id);
const known = (story, id) => chapterOf(story, id) ?? eventOf(story, id);
const row = ({ event, words, mark }) => ({ event, ...(words?.trim() ? { words: words.trim() } : {}), ...(mark?.trim() ? { mark: mark.trim() } : {}) });
const rows = (list) => list.map(row);

/* ---- what can be done ---- */

/* A chapter tells what was told in it, then what is only in its list. What the list says of an event is said of the wire that is told too. */
function setList(story, id, list) {
  const c = chapterOf(story, id), listed = new Map(list.map((x) => [x.event, x]));
  c.list = rows(list);
  const told = c.tells.filter((t) => !t.planned).map(({ event }) => ({ event, ...row(listed.get(event) ?? { event }) })), has = new Set(told.map((t) => t.event));
  c.tells = [...told, ...c.list.filter((x) => !has.has(x.event)).map((x) => ({ ...x, planned: true }))];
}
export { setList };
export const isTold = (story, event) => !!eventOf(story, event)?.elsewhere || story.chapters.some((c) => c.tells.some((t) => t.event === event && !t.planned));

export function setName(story, id, name) { known(story, id).name = name; }

/* `order` is [{ arc, chapters: [id] }], every arc in its order, one with no chapter too. */
export const orderOf = (story) => story.arcs.map((a) => ({ arc: a.id, chapters: story.chapters.filter((c) => c.arc.id === a.id).map((c) => c.id) }));
export function setOrder(story, order) {
  const all = new Map(story.chapters.map((c) => [c.id, c]));
  story.chapters = order.flatMap(({ arc, chapters }) => chapters.map((id) => Object.assign(all.get(id), { arc: { ...by(story.arcs, arc) } })));
}
/* `after`: a chapter of that arc, or null for the first place in it. */
export function putChapter(story, id, arc, after) {
  const order = orderOf(story).map((a) => ({ ...a, chapters: a.chapters.filter((c) => c !== id) })), to = order.find((a) => a.arc === arc).chapters;
  to.splice(after === null ? 0 : to.indexOf(after) + 1, 0, id);
  setOrder(story, order);
}
/* One place earlier or later; from the end of one arc it goes on into the next. Null where there is no further. */
export function beside(story, id, by_) {
  const order = orderOf(story), a = order.findIndex((x) => x.chapters.includes(id)), { chapters } = order[a], at = chapters.indexOf(id);
  if (by_ < 0) return at > 0 ? { arc: order[a].arc, after: chapters[at - 2] ?? null } : a > 0 ? { arc: order[a - 1].arc, after: order[a - 1].chapters.at(-1) ?? null } : null;
  return at < chapters.length - 1 ? { arc: order[a].arc, after: chapters[at + 1] } : a < order.length - 1 ? { arc: order[a + 1].arc, after: null } : null;
}
/* Chapters were dragged, and stand in this order now, which may be only some of the story's. One takes the arc of those it stands between;
   between two arcs it keeps its own where that is one of them, or else goes with the one before it. */
export function dropped(story, ids, shown) {
  for (const id of shown.filter((x) => ids.includes(x))) {
    const still = shown.filter((x) => x === id || !ids.includes(x) || shown.indexOf(x) < shown.indexOf(id)), at = still.indexOf(id);
    const before = still[at - 1], next = still[at + 1], arcOf = (c) => c && chapterOf(story, c).arc.id, own = arcOf(id);
    if (!before && !next) continue;
    const withNext = !before || (next && arcOf(next) !== arcOf(before) && arcOf(next) === own);
    const arc = arcOf(withNext ? next : before), there = orderOf(story).find((a) => a.arc === arc).chapters.filter((c) => c !== id);
    putChapter(story, id, arc, withNext ? there[there.indexOf(next) - 1] ?? null : before);
  }
}
export function addChapter(story, arc, after, id = newId(), name = "") {
  story.chapters.push({ id, name, arc: { ...by(story.arcs, arc) }, read: [], tells: [], list: [] });
  putChapter(story, id, arc, after);
  return id;
}
export function takeOutChapter(story, id) { story.chapters = story.chapters.filter((c) => c.id !== id); }

/* An event stands with the others of its time: after them, or where its time comes among the others. One with none comes last. */
export function placeEvent(story, id, when) {
  const e = eventOf(story, id), rest = story.events.filter((x) => x !== e), turn = (w) => story.periods.findIndex((p) => p.name === w);
  const beside_ = rest.filter((x) => x.when === when);
  if (when) { e.when = when; e.loose = beside_.length > 0 && beside_.every((x) => x.loose); } else { delete e.when; e.loose = true; }
  let at = rest.length;
  if (!e.loose) {
    const later = rest.findIndex((x) => x.loose || turn(x.when) > turn(when));
    at = beside_.length ? rest.indexOf(beside_.at(-1)) + 1 : later < 0 ? rest.length : later;
  }
  story.events = rest.toSpliced(at, 0, e);
}
export function addEvent(story, id = newId(), name = "", more = {}) { story.events.push({ id, name, loose: true, ...more }); return id; }
/* It goes out of every list with it. */
export function takeOutEvent(story, id) {
  story.events = story.events.filter((e) => e.id !== id);
  for (const c of story.chapters) if (c.list.some((x) => x.event === id)) setList(story, c.id, c.list.filter((x) => x.event !== id));
}
/* An event a person added is one the story had already: that one takes its place in the lists. */
export function useInstead(story, id, other) {
  for (const c of story.chapters) {
    if (!c.list.some((x) => x.event === id)) continue;
    const has = c.list.some((x) => x.event === other);
    setList(story, c.id, has ? c.list.filter((x) => x.event !== id) : c.list.map((x) => (x.event === id ? { ...x, event: other } : x)));
  }
  takeOutEvent(story, id);
}
/* Where something came from in `was` it comes back to, as near as that place still is: what could not be taken out stays. */
export function putBack(story, was, id) {
  const chapter = chapterOf(was, id), near = (all, there) => all.slice(0, all.indexOf(id)).reverse().find((x) => there.includes(x));
  if (chapter && !chapterOf(story, id)) {
    const all = orderOf(was).find((a) => a.arc === chapter.arc.id).chapters, there = orderOf(story).find((a) => a.arc === chapter.arc.id).chapters;
    story.chapters.push(copy(chapter));
    putChapter(story, id, chapter.arc.id, near(all, there) ?? null);
    setList(story, id, chapter.list.filter((x) => eventOf(story, x.event)));
  }
  if (eventOf(was, id) && !eventOf(story, id)) {
    const at = near(was.events.map((e) => e.id), story.events.map((e) => e.id));
    story.events.splice(at ? story.events.findIndex((e) => e.id === at) + 1 : 0, 0, copy(eventOf(was, id)));
    for (const c of was.chapters) {
      const now = chapterOf(story, c.id), of = c.list.find((x) => x.event === id);
      if (!now || !of) continue;
      const before = near(c.list.map((x) => x.event), now.list.map((x) => x.event));
      setList(story, c.id, now.list.toSpliced(before ? now.list.findIndex((x) => x.event === before) + 1 : 0, 0, of));
    }
  }
}

/* ---- what was changed ---- */

/* From one story to another, in a form that can be kept and put onto a third (`putOnto`). */
export function changesBetween(was, now) {
  // Asked at every letter typed, of stories of hundreds of events: so each is looked up, and never searched for.
  const byId = (all) => new Map(all.map((x) => [x.id, x])), [oldChapters, oldEvents, newChapters, newEvents] = [was.chapters, was.events, now.chapters, now.events].map(byId);
  const { chapters, events } = now, out = (a, b) => a.filter((x) => !b.has(x.id)).map(({ id, name }) => ({ id, name })), gone = out(was.events, newEvents);
  const both = (a, b) => b.flatMap((x) => (a.has(x.id) ? [[a.get(x.id), x]] : []));
  const names = (a, b) => both(a, b).filter(([o, x]) => (o.name ?? "") !== x.name.trim()).map(([o, x]) => ({ id: x.id, was: o.name ?? "", now: x.name.trim(), ...(x.another ? { another: true } : {}) }));
  const left = (list) => rows(list).filter((x) => !oldEvents.has(x.event) || newEvents.has(x.event)); // an event that goes takes itself out of the lists
  const kept = (list) => rows(list).map((x) => ({ ...x, name: newEvents.get(x.event).name })); // the name, for when it is gone by the time this is put onto a story
  const order = [orderOf(was), orderOf(now)];
  return {
    ...(same(...order) ? {} : { order: { was: order[0], now: order[1] } }),
    chapters: {
      add: chapters.filter((c) => !oldChapters.has(c.id)).map((c) => ({ id: c.id, name: c.name.trim(), list: kept(c.list) })),
      names: names(oldChapters, chapters),
      lists: both(oldChapters, chapters).filter(([o, c]) => !same(left(o.list), rows(c.list))).map(([o, c]) => ({ id: c.id, name: o.name ?? "", was: rows(o.list), now: kept(c.list) })),
      out: out(was.chapters, newChapters),
    },
    events: {
      add: events.filter((e) => !oldEvents.has(e.id)).map((e) => ({ id: e.id, name: e.name.trim(), when: e.when ?? "", ...(e.another ? { another: true } : {}) })),
      names: names(oldEvents, events),
      when: both(oldEvents, events).filter(([o, e]) => (o.when ?? "") !== (e.when ?? "")).map(([o, e]) => ({ id: e.id, name: o.name ?? "", was: o.when ?? "", now: e.when ?? "" })),
      out: gone,
    },
  };
}

/* Which chapters a person moved, by the fewest that explain the new order: those of the longest run that kept its order stayed. */
function movedIn({ was, now }) {
  const moved = new Set();
  for (const { arc, chapters } of now) {
    const old = was.find((a) => a.arc === arc)?.chapters ?? [], here = chapters.filter((id) => old.includes(id)), at = here.map((id) => old.indexOf(id));
    for (const id of chapters) if (!old.includes(id)) moved.add(id);
    const best = at.map(() => 1), from = at.map(() => -1);
    for (let i = 0; i < at.length; i++) for (let j = 0; j < i; j++) if (at[j] < at[i] && best[j] + 1 > best[i]) { best[i] = best[j] + 1; from[i] = j; }
    const stay = new Set();
    for (let i = best.indexOf(Math.max(0, ...best)); i >= 0; i = from[i]) stay.add(here[i]);
    for (const id of here) if (!stay.has(id)) moved.add(id);
  }
  return moved;
}
const existing = ({ was, now }) => { const all = new Set(was.flatMap((a) => a.chapters)); return { was, now: now.map((a) => ({ ...a, chapters: a.chapters.filter((id) => all.has(id)) })) }; };

/* The same as a story's site takes it: one change after another, each as docs/load-and-save.md says, with `of`, the thing each is about, and
   `seen`, what the page was shown of all it changes. */
export function toSend(was, now) {
  const d = changesBetween(was, now), changes = [], of = [], seen = { chapters: {}, events: {} };
  const put = (id, change) => { changes.push(change); of.push(id); };
  const saw = (id) => { const c = chapterOf(was, id), e = eventOf(was, id); if (c) seen.chapters[id] = c.seen; if (e) seen.events[id] = e.seen; };
  const period = (name) => by(was.periods.map((p) => ({ id: p.name, is: p.id })), name)?.is ?? name, another = (x) => (x.another ? { new: true } : {});
  for (const { id } of d.events.out) { put(id, { do: "remove_event", event: id }); saw(id); }
  for (const { id } of d.chapters.out) { put(id, { do: "remove_chapter", chapter: id }); saw(id); }
  for (const x of d.events.names) { put(x.id, { do: "rename_event", event: x.id, name: x.now, ...another(x) }); saw(x.id); }
  for (const x of d.events.when) { put(x.id, { do: "place_event", event: x.id, ...(x.now ? { period: period(x.now) } : {}) }); saw(x.id); }
  for (const x of d.events.add) put(x.id, { do: "add_event", as: x.id, name: x.name, ...(x.when ? { period: period(x.when) } : {}), ...another(x) });
  for (const x of d.chapters.names) { put(x.id, { do: "rename_chapter", chapter: x.id, name: x.now }); saw(x.id); }
  if (d.order) {
    const moved = movedIn(d.order);
    for (const { arc, chapters } of d.order.now) for (const [i, id] of chapters.entries()) {
      const after = chapters[i - 1] ?? "first";
      if (isNew(id)) put(id, { do: "add_chapter", as: id, arc, after, name: by(d.chapters.add, id).name });
      else if (moved.has(id)) put(id, { do: "move_chapter", chapter: id, arc, after });
    }
    seen.order = was.order;
  }
  for (const x of d.chapters.lists) { put(x.id, { do: "list_events", chapter: x.id, events: rows(x.now) }); saw(x.id); }
  for (const x of d.chapters.add) if (x.list.length) put(x.id, { do: "list_events", chapter: x.id, events: rows(x.list) });
  return { changes, of, seen };
}
export const howMany = (d) => (d.order ? movedIn(existing(d.order)).size : 0) + [d.chapters, d.events].flatMap(Object.values).reduce((n, l) => n + l.length, 0);

/* ---- onto a story that has moved on ---- */

/* Two orders in one: the first one's, with what only the second has put after the nearest one that stood before it there. */
function merged(first, second, may) {
  const out = first.map((a) => ({ arc: a.arc, chapters: a.chapters.filter(may) })), has = new Set(out.flatMap((a) => a.chapters));
  for (const { arc, chapters } of second) for (const [i, id] of chapters.entries()) {
    if (has.has(id) || !may(id)) continue;
    const to = out.find((a) => a.arc === arc) ?? out[0], before = chapters.slice(0, i).reverse().find((x) => to.chapters.includes(x));
    to.chapters.splice(before ? to.chapters.indexOf(before) + 1 : 0, 0, id);
    has.add(id);
  }
  return out;
}

/* Changes put onto a story that may have changed since they were made: { story, asks, notes }. Where somebody else changed the same thing to
   something else, the story keeps theirs and it is asked which stands: [{ id, is: "name" | "when" | "list" | "order", yours, now }], for `letStand`.
   What can no longer be done is left out, and said: [{ id?, name, is: "gone" | "told" | "placed" | "period", yours? }]. */
export function putOnto(fresh, d) {
  const story = copy(fresh), asks = [], notes = [], lost = new Set();
  const ask = (id, is, was, yours, now, set) => { if (same(now, was)) set(yours); else if (!same(now, yours)) asks.push({ id, is, yours, now }); };
  const there = ({ id, name }, find) => { const x = find(story, id); if (!x && !lost.has(id)) { lost.add(id); notes.push({ id, name, is: "gone" }); } return x; }; // said once, by the name it had

  for (const x of d.events.add) { addEvent(story, x.id, x.name, x.another ? { another: true } : {}); if (by(story.periods.map((p) => ({ id: p.name })), x.when)) placeEvent(story, x.id, x.when); }
  for (const x of d.events.names) { const e = there({ id: x.id, name: x.was }, eventOf); if (e) ask(x.id, "name", x.was, x.now, e.name ?? "", (name) => { e.name = name; if (x.another) e.another = true; }); }
  for (const x of d.events.when) {
    const e = there(x, eventOf);
    if (!e) continue;
    if (e.whenTold) notes.push({ id: x.id, name: e.name, is: "placed" });
    else if (x.now && !story.periods.some((p) => p.name === x.now)) notes.push({ id: x.id, name: e.name, is: "period", yours: x.now });
    else ask(x.id, "when", x.was, x.now, e.when ?? "", (when) => placeEvent(story, x.id, when));
  }
  for (const x of d.events.out) if (eventOf(story, x.id)) { if (isTold(story, x.id)) notes.push({ id: x.id, name: x.name, is: "told" }); else takeOutEvent(story, x.id); }

  const stays = (id) => chapterOf(fresh, id)?.read?.length > 0, out = new Set(d.chapters.out.map((x) => x.id).filter((id) => !stays(id)));
  for (const x of d.chapters.out) if (stays(x.id)) notes.push({ id: x.id, name: x.name, is: "told" });
  const lists = (list) => rows(list).filter((x) => eventOf(story, x.event)), away = new Set([...d.events.out.map((x) => x.id), ...lost]);
  for (const { event, name } of new Map(d.chapters.lists.flatMap((x) => x.now.filter((l) => !x.was.some((w) => w.event === l.event))).concat(d.chapters.add.flatMap((x) => x.list)).map((x) => [x.event, x])).values())
    if (!eventOf(story, event) && !away.has(event)) { away.add(event); notes.push({ name: name ?? "", is: "gone" }); }
  for (const x of d.chapters.names) { const c = there({ id: x.id, name: x.was }, chapterOf); if (c) ask(x.id, "name", x.was, x.now, c.name ?? "", (name) => { c.name = name; }); }
  for (const x of d.chapters.lists) { const c = there(x, chapterOf); if (c) ask(x.id, "list", lists(x.was), lists(x.now), rows(c.list), (list) => setList(story, x.id, list)); }

  if (d.order && story.arcs.length) {
    for (const x of d.chapters.add) story.chapters.push({ id: x.id, name: x.name, arc: { ...story.arcs[0] }, read: [], tells: [], list: [] });
    const all = new Set(story.chapters.map((c) => c.id)), arcs = new Set(story.arcs.map((a) => a.id)), may = (id) => all.has(id) && !out.has(id);
    const here = orderOf(fresh), old = new Set(d.order.was.flatMap((a) => a.chapters)), only = (order, ids) => order.map((a) => ({ arc: a.arc, chapters: a.chapters.filter((id) => ids(id)) }));
    const [was, mine] = [d.order.was, d.order.now].map((o) => o.filter((a) => arcs.has(a.arc)));
    for (const a of story.arcs) for (const o of [was, mine]) if (!o.some((x) => x.arc === a.id)) o.push({ arc: a.id, chapters: [] });
    const inTurn = (o) => story.arcs.map((a) => o.find((x) => x.arc === a.id)), kept = (id) => old.has(id) && may(id) && here.some((a) => a.chapters.includes(id));
    const [w, m, h] = [was, mine, here].map((o) => only(inTurn(o), kept));
    const yours = merged(inTurn(mine), here, may), now = merged(here, inTurn(mine), may);
    setOrder(story, same(w, m) || !same(w, h) ? now : yours);
    if (!same(w, m) && !same(w, h) && !same(yours, now)) asks.push({ is: "order", yours, now });
    for (const x of d.chapters.add) setList(story, x.id, lists(x.list));
  }
  for (const id of out) takeOutChapter(story, id);
  return { story, asks, notes };
}
/* The person says that theirs stands. */
export function letStand(story, { id, is, yours }) {
  if (is === "order") setOrder(story, yours);
  else if (is === "list") setList(story, id, yours);
  else if (is === "when") placeEvent(story, id, yours);
  else setName(story, id, yours);
}

/* ---- in words ---- */

/* Each change in a line: [{ id, words }], `id` being what it is about where that is still there. */
export function inWords(was, now, { event = "event", chapter = "chapter" } = {}) {
  const d = changesBetween(was, now), cut = (t) => (t.length > 60 ? t.slice(0, 59).trimEnd() + "…" : t), q = (name, thing) => (name?.trim() ? `“${cut(name.trim())}”` : `${/^[aeiou]/.test(thing) ? "an" : "a"} ${thing} with no name yet`);
  const c = (id) => q((chapterOf(now, id) ?? chapterOf(was, id)).name, chapter), e = (id) => q((eventOf(now, id) ?? eventOf(was, id)).name, event);
  const arcs = now.arcs.length > 1, line = (id, words) => ({ id, words });
  const stands = (id) => { const a = orderOf(now).find((x) => x.chapters.includes(id)), at = a.chapters.indexOf(id); return (at ? `after ${c(a.chapters[at - 1])}` : "to the beginning") + (arcs ? ` in ${q(by(now.arcs, a.arc).name, "arc")}` : ""); };
  return [
    ...d.chapters.add.map((x) => line(x.id, `Added the ${chapter} ${c(x.id)}`)),
    ...(d.order ? [...movedIn(existing(d.order))].map((id) => line(id, `Moved ${c(id)} ${stands(id)}`)) : []),
    ...d.chapters.names.map((x) => line(x.id, `Renamed ${q(x.was, chapter)} to ${q(x.now, chapter)}`)),
    ...d.chapters.lists.map((x) => {
      const has = (l, r) => l.some((y) => y.event === r.event), more = x.now.filter((r) => !has(x.was, r)), less = x.was.filter((r) => !has(x.now, r) && eventOf(now, r.event));
      return line(x.id, `Changed what ${c(x.id)} is to tell${more.length ? `: ${more.map((r) => e(r.event)).join(", ")} put in` : ""}${less.length ? `${more.length ? ";" : ":"} ${less.map((r) => e(r.event)).join(", ")} taken out` : ""}`);
    }),
    ...d.chapters.out.map((x) => line(null, `Took out the ${chapter} ${q(x.name, chapter)}`)),
    ...d.events.add.map((x) => line(x.id, `Added the ${event} ${e(x.id)}`)),
    ...d.events.names.map((x) => line(x.id, `Renamed ${q(x.was, event)} to ${q(x.now, event)}`)),
    ...d.events.when.map((x) => line(x.id, x.now ? `Put ${e(x.id)} in “${x.now}”` : `Took ${e(x.id)} out of its time`)),
    ...d.events.out.map((x) => line(null, `Took out the ${event} ${q(x.name, event)}`)),
  ];
}
