// What page/story-changes.js tells of a changed story, held against a site that takes it by its own rules (story-site.mjs), over many made-up
// stories and changes. Runs in node alone: no browser. story-changes.mjs [how many] [the first one's number]
import assert from "node:assert/strict";
import { isDeepStrictEqual } from "node:util";
import * as has from "../page/story-changes.js";
import { storySite } from "./story-site.mjs";

let n = 0; const check = async (name, does) => { await does(); n++; console.log(`PASS  ${name}`); };
const chance = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const siteOf = (state) => { let s = structuredClone(state); return { ...storySite({ get: () => structuredClone(s), set: (x) => { s = structuredClone(x); } }), get state() { return s; } }; };

function madeUp(r) {
  const of = (k) => Math.floor(r() * k), arcs = Array.from({ length: 1 + of(3) }, (_, i) => ({ id: `a${i}`, name: `Arc ${i}` })), periods = Array.from({ length: of(4) }, (_, i) => ({ id: `p${i}`, name: `Year ${i}` }));
  const events = Array.from({ length: of(9) }, (_, i) => ({ id: `e${i}`, name: `Thing ${i}`, ...(periods.length && r() < 0.7 ? { when: periods[of(periods.length)].name, ...(r() < 0.3 ? { told: true } : {}) } : {}) }));
  const some = (all, p) => all.filter(() => r() < p).sort(() => r() - 0.5).map((e) => e.id);
  const chapters = arcs.flatMap((a) => Array.from({ length: of(5) }, (_, i) => ({ id: `${a.id}c${i}`, name: r() < 0.1 ? "" : `Chapter ${a.id} ${i}`, arc: a.id, told: r() < 0.5 ? some(events, 0.2) : [], list: some(events, 0.25).map((event) => ({ event, ...(r() < 0.3 ? { words: "Only this." } : {}), ...(r() < 0.3 ? { mark: "planted" } : {}) })) })));
  return { name: "S", arcs, periods, events, chapters, once: {}, next: [], sent: [] };
}
/* One thing a person can do on the page. */
let named = 0;
function doOne(story, r) {
  const of = (all) => all[Math.floor(r() * all.length)], c = of(story.chapters), e = of(story.events), a = of(story.arcs), ids = story.chapters.map((x) => x.id);
  const all = [
    () => has.addChapter(story, a.id, of([null, ...has.orderOf(story).find((x) => x.arc === a.id).chapters]), undefined, `New chapter ${named += 1}`),
    () => has.addEvent(story, undefined, `New thing ${named += 1}`),
    () => c && has.setName(story, c.id, `Renamed ${named += 1}`), () => e && has.setName(story, e.id, `Other ${named += 1}`),
    () => c && has.putChapter(story, c.id, a.id, of([null, ...has.orderOf(story).find((x) => x.arc === a.id).chapters.filter((x) => x !== c.id)])),
    () => { const to = c && has.beside(story, c.id, r() < 0.5 ? -1 : 1); if (to) has.putChapter(story, c.id, to.arc, to.after); },
    () => { if (c) { const rest = ids.filter((x) => x !== c.id), at = Math.floor(r() * (rest.length + 1)); has.dropped(story, [c.id], rest.toSpliced(at, 0, c.id)); } },
    () => c && !c.read?.length && has.takeOutChapter(story, c.id), () => e && !has.isTold(story, e.id) && has.takeOutEvent(story, e.id),
    () => e && !e.whenTold && has.placeEvent(story, e.id, of(["", ...story.periods.map((p) => p.name)])),
    () => { if (c && e) has.setList(story, c.id, c.list.some((x) => x.event === e.id) ? c.list.filter((x) => x.event !== e.id) : c.list.toSpliced(Math.floor(r() * (c.list.length + 1)), 0, { event: e.id, ...(r() < 0.4 ? { mark: "reveal", words: " Said. " } : {}) })); },
    () => c?.list.length > 1 && has.setList(story, c.id, [...c.list].reverse()),
  ];
  of(all)();
}
/* What a story says, by names, since the site gives what is new another id; and no mark, nor in which order events of one time stand. */
const plain = (s) => {
  const e = new Map(s.events.map((x) => [x.id, x.name])), c = new Map(s.chapters.map((x) => [x.id, x.name || x.id]));
  return { events: s.events.map((x) => `${x.name}|${x.when ?? ""}`).sort(), order: has.orderOf(s).map((a) => [a.arc, a.chapters.map((x) => c.get(x))]),
    lists: s.chapters.map((x) => [x.name || x.id, x.list.map((l) => [e.get(l.event), l.words ?? "", l.mark ?? ""])]), told: s.chapters.map((x) => [x.name || x.id, x.tells.filter((t) => !t.planned).map((t) => e.get(t.event))]) };
};
const MANY = Number(process.argv[2]) || 3000, FROM = Number(process.argv[3]) || 1;
const send = async (site, was, now) => { const { changes, seen, of } = has.toSend(was, now); assert.equal(of.length, changes.length); return changes.length ? site.save({ once: `w${named += 1}`, changes, seen }) : { saved: true, made: {} }; };

await check(`${MANY} stories changed at random are saved as they stood on the page`, async () => {
  for (let seed = FROM; seed < FROM + MANY; seed++) {
    const r = chance(seed), site = siteOf(madeUp(r)), was = await site.read(), now = structuredClone(was);
    for (let i = 0, many = 1 + Math.floor(r() * 12); i < many; i++) doOne(now, r);
    const answer = await send(site, was, now).catch((e) => { throw new Error(`${seed}: ${e.message}`); });
    assert.equal(answer.saved, true, `${seed}: ${JSON.stringify([answer, has.toSend(was, now).changes])}`);
    assert.deepEqual(plain(await site.read()), plain(now), `${seed}: ${JSON.stringify(has.toSend(was, now).changes)}`);
    assert.equal(has.howMany(has.changesBetween(was, now)) > 0, has.inWords(was, now).length > 0, `${seed}: counted, and in words`);
  }
});
await check("what was changed and changed back is no change", async () => {
  const was = await siteOf(madeUp(chance(7))).read(), now = structuredClone(was), id = was.chapters[0].id;
  has.setName(now, id, "Another"); has.setName(now, id, was.chapters[0].name); const added = has.addEvent(now, undefined, "Gone again"); has.takeOutEvent(now, added);
  assert.equal(has.howMany(has.changesBetween(was, now)), 0); assert.deepEqual(has.toSend(was, now).changes, []);
});
await check("changes put onto the very story they were made in give that story, with nothing to ask", async () => {
  for (let seed = FROM; seed < FROM + MANY; seed++) {
    const r = chance(seed), was = await siteOf(madeUp(r)).read(), now = structuredClone(was);
    for (let i = 0; i < 6; i++) doOne(now, r);
    const all = has.putOnto(was, JSON.parse(JSON.stringify(has.changesBetween(was, now))));
    assert.deepEqual([all.asks, all.notes], [[], []], String(seed)); assert.deepEqual(plain(all.story), plain(now), String(seed));
  }
});
await check(`two people at once, ${MANY} times: what comes of it is saved, theirs is kept wherever it was not asked, and what was asked stands as it was said`, async () => {
  let asked = 0, noted = 0, both = 0;
  for (let seed = FROM; seed < FROM + MANY; seed++) {
    const r = chance(seed), site = siteOf(madeUp(r)), was = await site.read(), mine = structuredClone(was), theirs = structuredClone(was);
    for (let i = 0; i < 4; i++) { doOne(mine, r); doOne(theirs, r); }
    assert.equal((await send(site, was, theirs)).saved, true, `${seed}: theirs`);
    const first = await send(site, was, mine); // refused where they touched the same thing, and only then
    const now = await site.read(), all = has.putOnto(now, JSON.parse(JSON.stringify(has.changesBetween(was, mine))));
    if (first.saved) continue;
    assert.ok(first.behind || first.problems, `${seed}: ${JSON.stringify(first)}`); // an event only named in a list may be gone, which no mark tells
    asked += all.asks.length; noted += all.notes.length;
    for (const n of all.notes.filter((x) => x.is === "gone" && x.id)) assert.equal(n.name, (has.chapterOf(was, n.id) ?? has.eventOf(was, n.id)).name ?? "", `${seed}: what is gone is said by the name it had`);
    for (const a of all.asks) if (r() < 0.5) { has.letStand(all.story, a); if (a.is === "name") assert.equal((has.chapterOf(all.story, a.id) ?? has.eventOf(all.story, a.id)).name, a.yours); if (a.is === "order") assert.deepEqual(has.orderOf(all.story).map((x) => x.chapters), a.yours.map((x) => x.chapters), String(seed)); }
    const again = await send(site, now, all.story);
    assert.equal(again.saved, true, `${seed}: ${JSON.stringify([again, has.toSend(now, all.story).changes])}`);
    const end = await site.read(); assert.deepEqual(plain(end), plain(all.story), String(seed));
    /* Of what is there still, each name, time and list they changed is as they left it, but where the person was asked, or had changed the
       same thing to the same. */
    const d = has.changesBetween(was, now), about = (id, is) => all.asks.some((a) => a.id === id && a.is === is);
    for (const x of [...d.chapters.names, ...d.events.names]) { const it = has.chapterOf(all.story, x.id) ?? has.eventOf(all.story, x.id); if (it && !about(x.id, "name")) assert.equal(it.name, x.now, `${seed}: their name`); }
    for (const x of d.events.when) { const it = has.eventOf(all.story, x.id); if (it && !about(x.id, "when")) assert.equal(it.when ?? "", x.now, `${seed}: their time`); }
    const mineOf = has.changesBetween(was, mine).chapters.lists, left = (list) => list.map(({ name, ...l }) => l).filter((l) => has.eventOf(all.story, l.event));
    for (const x of d.chapters.lists) {
      const it = has.chapterOf(all.story, x.id), me = mineOf.find((y) => y.id === x.id);
      if (!it || about(x.id, "list")) continue;
      // All they did was to take out what is gone from the story by now: then the list may be as I left it.
      if (me && isDeepStrictEqual(left(x.was), left(x.now))) { assert.deepEqual(it.list, left(me.now), `${seed}: my list`); both++; } else assert.deepEqual(it.list, left(x.now), `${seed}: their list`);
    }
    /* A chapter or event they made is there still, and so is each I made. */
    for (const s of [theirs, mine]) for (const x of [...s.chapters, ...s.events].filter((y) => has.isNew(y.id))) assert.ok([...end.chapters, ...end.events].some((y) => y.name === x.name), `${seed}: ${x.name} is lost`);
  }
  console.log(`      ${asked} questions, ${noted} notes, ${both} lists changed by both to one end`);
  assert.ok(asked > MANY / 20 && noted > MANY / 100);
});
await check("what the site says stays is put back where it was, in its lists too", async () => {
  for (let seed = FROM; seed < FROM + MANY; seed++) {
    const r = chance(seed), was = await siteOf(madeUp(r)).read(), now = structuredClone(was), e = was.events.find((x) => !has.isTold(was, x.id)), c = was.chapters.find((x) => !x.read.length);
    if (!e || !c) continue;
    has.takeOutEvent(now, e.id); has.putBack(now, was, e.id); assert.deepEqual([plain(now), now.events.map((x) => x.id)], [plain(was), was.events.map((x) => x.id)], String(seed));
    has.takeOutChapter(now, c.id); has.putBack(now, was, c.id); assert.deepEqual(plain(now), plain(was), String(seed));
  }
});
await check("a chapter goes one place earlier or later, and on into the arc beside it", () => {
  const story = { arcs: ["x", "y", "z"].map((id) => ({ id, name: id })), periods: [], events: [], chapters: [["1", "x"], ["2", "x"], ["3", "z"]].map(([id, a]) => ({ id, name: id, arc: { id: a }, tells: [], list: [] })) }, at = () => has.orderOf(story).map((a) => a.chapters.join("")).join("|");
  const go = (id, by) => { const to = has.beside(story, id, by); if (to) has.putChapter(story, id, to.arc, to.after); return at(); };
  assert.deepEqual([go("1", 1), go("1", 1), go("1", 1), go("1", 1), go("1", 1)], ["21||3", "2|1|3", "2||13", "2||31", "2||31"]); assert.deepEqual([go("1", -1), go("2", -1)], ["2||13", "2||13"]);
});
await check("dragged between two arcs it keeps its own where it stands beside it, and else goes with the one before", () => {
  const make = () => ({ arcs: ["x", "y", "z"].map((id) => ({ id, name: id })), periods: [], events: [], chapters: [["1", "x"], ["2", "x"], ["3", "y"], ["4", "z"]].map(([id, a]) => ({ id, name: id, arc: { id: a }, tells: [], list: [] })) });
  const drop = (ids, shown) => { const s = make(); has.dropped(s, ids, shown); return has.orderOf(s).map((a) => a.chapters.join("")).join("|"); };
  assert.equal(drop(["1"], ["2", "1", "3", "4"]), "21|3|4"); assert.equal(drop(["4"], ["1", "2", "4", "3"]), "124|3|"); assert.equal(drop(["3"], ["1", "2", "4", "3"]), "12||43"); assert.equal(drop(["3"], ["3", "1", "2", "4"]), "312||4"); assert.equal(drop(["1", "2"], ["3", "1", "2", "4"]), "|312|4");
});
await check("an event that is one the story has takes its place in the lists, once in each", () => {
  const row = (event) => ({ event }), s = { arcs: [{ id: "x" }], periods: [], events: [{ id: "a", name: "A" }], chapters: ["1", "2"].map((id) => ({ id, name: id, arc: { id: "x" }, tells: [], list: [] })) };
  const id = has.addEvent(s, undefined, "a"); has.setList(s, "1", [row(id)]); has.setList(s, "2", [row("a"), row(id)]); has.useInstead(s, id, "a");
  assert.deepEqual(s.chapters.map((c) => c.list), [[row("a")], [row("a")]]); assert.equal(s.events.length, 1);
});
console.log(`story-changes: all ${n} passed`);
