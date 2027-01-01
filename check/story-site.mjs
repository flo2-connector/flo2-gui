/* A site that keeps one story and takes changes to it, by its own small code and not the page's: what docs/load-and-save.md, "A story to
   change", asks of one. It runs in node and, handed over as text, in the page itself, where `kept` outlives a reload.

   `kept` is { get(), set(state) }. A state is { name, arcs: [{ id, name }], periods: [{ id, name }], events: [{ id, name, when?, told? }],
   chapters: [{ id, name, arc, told: [event], list: [{ event, words?, mark? }] }], once: {}, next: [], sent: [] }, `told` of an event being that
   a telling says when it happened. `next` is what goes wrong with the next saves, one after another: "lost" is made and its answer lost,
   "never" is made and nothing is ever heard of it,
   "cut" never arrives, "out" is a sign-in that has ended, { stays: id } a thing something else rests on, "unread" a read that fails. */
export function storySite(kept) {
  const markOf = (x) => JSON.stringify(x), chapterMark = (c) => markOf([c.name, c.list]), eventMark = (e) => markOf([e.name, e.when ?? ""]);
  const inArcs = (s) => s.arcs.map((a) => [a.id, s.chapters.filter((c) => c.arc === a.id).map((c) => c.id)]);
  const failed = (message, more) => Object.assign(new Error(message), more);
  function read(s = kept.get()) {
    const turn = (e) => { const at = s.periods.findIndex((p) => p.name === e.when); return at < 0 ? s.periods.length : at; };
    return {
      name: s.name, arcs: s.arcs, periods: s.periods, order: markOf(inArcs(s)),
      events: [...s.events].sort((a, b) => turn(a) - turn(b)).map((e) => ({ id: e.id, name: e.name, seen: eventMark(e), ...(e.when ? { when: e.when } : { loose: true }), ...(e.told ? { whenTold: true } : {}) })),
      chapters: s.arcs.flatMap((a) => s.chapters.filter((c) => c.arc === a.id)).map((c) => ({
        id: c.id, name: c.name, arc: s.arcs.find((a) => a.id === c.arc), seen: chapterMark(c), list: c.list, read: c.told.length ? [{ name: `The telling of ${c.id}`, href: "#told" }] : [],
        tells: [...c.told.map((event) => ({ ...c.list.find((x) => x.event === event), event })), ...c.list.filter((x) => !c.told.includes(x.event)).map((x) => ({ ...x, planned: true }))],
      })),
    };
  }
  function apply(s, { changes, seen }) {
    const wrong = [], alike = [], made = {}, no = (change, words) => { wrong.push({ change, words }); }, is = (id) => made[id] ?? id;
    const needs = { chapters: new Set(), events: new Set(), order: false };
    for (const c of changes) {
      if (["rename_chapter", "remove_chapter", "list_events"].includes(c.do)) needs.chapters.add(c.chapter);
      if (["rename_event", "remove_event", "place_event"].includes(c.do)) needs.events.add(c.event);
      if (["add_chapter", "move_chapter", "remove_chapter"].includes(c.do)) needs.order = true;
    }
    const words = new Set(changes.map((c) => c.as).filter(Boolean));
    for (const kind of ["chapters", "events"]) for (const id of needs[kind]) if (!words.has(id) && !(id in seen[kind])) throw new Error(`not said to be seen: ${id}`);
    if (needs.order && !seen.order) throw new Error("the order is not said to be seen");
    const since = Object.entries(seen.chapters).some(([id, m]) => { const c = s.chapters.find((x) => x.id === id); return !c || chapterMark(c) !== m; })
      || Object.entries(seen.events).some(([id, m]) => { const e = s.events.find((x) => x.id === id); return !e || eventMark(e) !== m; }) || (seen.order && seen.order !== markOf(inArcs(s)));
    if (since) return { saved: false, behind: true };
    const arcs = s.arcs.map((a) => ({ id: a.id, all: s.chapters.filter((c) => c.arc === a.id) })), lists = [];
    const find = (id) => { for (const a of arcs) { const at = a.all.findIndex((c) => c.id === is(id)); if (at >= 0) return { a, at, c: a.all[at] }; } return null; };
    const placeIn = (a, after, not) => { const ids = a.all.filter((c) => c.id !== not).map((c) => c.id); return after === undefined ? ids.length : after === "first" ? 0 : ids.indexOf(is(after)) + 1 || null; };
    const event = (id) => s.events.find((e) => e.id === is(id)), bare = (n) => n.toLowerCase().replace(/^the /, "");
    const like = (i, name, more, not) => { const near = more ? [] : s.events.filter((e) => e.id !== not && bare(e.name) === bare(name)); if (near.length) { alike.push({ change: i, name, events: near.map(({ id, name: n }) => ({ id, name: n })) }); no(i, `“${name}” may be one the story has.`); } return near.length > 0; };
    for (const [i, c] of changes.entries()) {
      if (c.name !== undefined && !c.name.trim()) { no(i, "It has a name."); continue; }
      if (c.do === "remove_event") {
        const e = event(c.event), stays = s.stays === c.event || s.chapters.some((x) => x.told.includes(e?.id));
        if (!e) no(i, "There is no such event."); else if (stays) no(i, `“${e.name}” stays, since something still rests on it.`);
        else { s.events = s.events.filter((x) => x !== e); for (const a of arcs) for (const x of a.all) x.list = x.list.filter((r) => r.event !== e.id); }
      } else if (c.do === "remove_chapter") {
        const f = find(c.chapter); if (!f) no(i, "There is no such chapter."); else if (f.c.told.length) no(i, `“${f.c.name}” stays, since something is told in it.`); else f.a.all.splice(f.at, 1);
      } else if (c.do === "rename_event") { const e = event(c.event); if (!like(i, c.name, c.new, e.id)) e.name = c.name;
      } else if (c.do === "place_event") {
        const e = event(c.event), p = s.periods.find((x) => x.id === c.period); if (e.told) no(i, `“${e.name}” stays where it is.`); else if (c.period && !p) no(i, "There is no such period."); else if (p) e.when = p.name; else delete e.when;
      } else if (c.do === "add_event") { const p = s.periods.find((x) => x.id === c.period); if (c.period && !p) no(i, "There is no such period."); else if (!like(i, c.name, c.new)) { made[c.as] = `event-${s.next_id = (s.next_id ?? 0) + 1}`; s.events.push({ id: made[c.as], name: c.name, ...(p ? { when: p.name } : {}) }); }
      } else if (c.do === "rename_chapter") find(c.chapter).c.name = c.name;
      else if (c.do === "add_chapter" || c.do === "move_chapter") {
        const f = c.do === "move_chapter" && find(c.chapter), to = arcs.find((a) => a.id === (c.arc ?? f.a.id)), at = to && placeIn(to, c.after, f ? f.c.id : null);
        if (c.do === "move_chapter" && !f) no(i, "There is no such chapter."); else if (at === null || at === undefined) no(i, "There is no such place.");
        else { if (f) f.a.all.splice(f.at, 1); else made[c.as] = `chapter-${s.next_id = (s.next_id ?? 0) + 1}`; to.all.splice(at, 0, f ? f.c : { id: made[c.as], name: c.name, told: [], list: [] }); }
      } else if (c.do === "list_events") lists.push([i, c]);
      else throw new Error(`no such change: ${c.do}`);
    }
    for (const [i, c] of lists) {
      const f = find(c.chapter), rows = c.events.map(({ event: e, ...more }) => ({ event: is(e), ...more }));
      if (Object.keys(Object.assign({}, ...c.events)).some((k) => !["event", "words", "mark"].includes(k))) throw new Error("no such word in a list");
      if (!f) no(i, "There is no such chapter."); else if (rows.some((r) => !event(r.event)) || new Set(rows.map((r) => r.event)).size < rows.length) no(i, "Not a list of this story's events."); else f.c.list = rows;
    }
    if (wrong.length) return { saved: false, problems: wrong, ...(alike.length ? { alike } : {}) };
    s.chapters = arcs.flatMap((a) => a.all.map((c) => ({ ...c, arc: a.id })));
    return { saved: true, made };
  }
  return {
    async read() { const s = kept.get(); if (s.next[0] === "unread") { s.next.shift(); kept.set(s); throw failed("The story could not be read just now."); } return read(s); },
    async save(sent) {
      const was = kept.get(), wrong = ["unread"].includes(was.next[0]) ? undefined : was.next.shift();
      was.sent.push(structuredClone(sent)); kept.set(was);
      if (wrong === "cut") throw failed("The site could not be reached.", { unknown: true });
      if (wrong === "out") throw failed("Your sign-in here has ended.", { act: { words: "Sign in again", does: () => { globalThis.wentToSignIn = true; } } });
      if (was.once[sent.once]) return { saved: true, ...was.once[sent.once] };
      const s = structuredClone(was); if (wrong?.stays) s.stays = wrong.stays;
      const answer = apply(s, sent); delete s.stays;
      if (answer.saved) { s.once[sent.once] = { made: answer.made }; kept.set(s); }
      if (wrong === "never") return new Promise(() => {});
      if (wrong === "lost") throw failed("The site could not be reached.", { unknown: true });
      return answer;
    },
  };
}
