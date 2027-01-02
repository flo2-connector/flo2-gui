/* A number of the design, such as a wingspan: shown on its record, and the form where a person types another. What that does to the calculations that
   take it is worked out by flo2 and shown before anything is saved; numbers the same calculations take can be changed along with it, and a shape that
   has the number as its own follows in the same save: its new sizes are flo2's to say, how large it becomes is worked out here. entering.js
   keeps the form and saves it; what flo2 does with it is in docs/load-and-save.md. */
import { el } from "./elements.js";

const DIRECTION = { maximum: "at most ", minimum: "at least " }, MOST = 12, PAUSE = 500;
const inWords = (n, unit) => `${n}${unit ? ` ${unit}` : ""}`;
/* A name a program gave, such as gust_stalls_the_wing. */
const readable = (name) => (/\s/.test(name) ? name : name.replace(/[_-]/g, " "));
const typed = (words) => { const t = words.trim().replace(/^(-?\d*),(\d+)$/, "$1.$2"); return /^-?(\d+(\.\d+)?|\.\d+)$/.test(t) ? Number(t) : null; };

/* ---- on a record ---- */
export const hasNumber = (r) => r.kind === "Constraint" && typeof r.props.limit === "number";
/* `open(id)`: go to that record. */
export function numberPart(r, open) {
  if (!hasNumber(r)) return [];
  const { limit, unit = "", direction, limit_source: from = "" } = r.props, by = r.links.find((l) => l.id === from);
  return [el("p", {}, "Its number: ", el("strong", { textContent: `${DIRECTION[direction] ?? ""}${inWords(limit, unit)}` })),
    from.startsWith("art:calculation:") ? el("p", { className: "quiet" }, "It is worked out, and follows when what it comes from is changed. ", by ? el("button", { type: "button", className: "record", onclick: () => open(by.id) }, el("span", { textContent: "How it is worked out" })) : null) : null];
}

/* ---- the form ---- */
/* `tries(numbers)`: what flo2 says they would do; `file(name)`: what is in a file of the design; `area`: a field for a longer text. Gives what entering.js makes a form of, and `state`: what is typed, to
   be kept and put back as one value. */
export function numberForm(r, { tries, file, area }) {
  const main = { id: r.id, name: r.name, value: r.props.limit, unit: r.props.unit ?? "" }, all = new Map([[main.id, main]]), words = new Map(), inputs = new Map();
  const why = area({ ariaLabel: "Why it changes" }), others = el("div", { className: "numbers" }), beside = el("details", { hidden: true }, el("summary", { textContent: "Change other numbers with it" }), others);
  const does = el("div", { className: "does", ariaLive: "polite" });
  const files = new Map(); // each shape's file, read once while the form is open
  let shown = null, turn = 0, waits; // `shown`: { of, mark }, the numbers that stand worked out in the form

  const value = (n) => (words.has(n.id) ? typed(words.get(n.id)) : n.value), wrong = () => [...all.values()].find((n) => value(n) === null);
  const asked = () => [main, ...[...all.values()].filter((n) => n !== main && value(n) !== n.value)].map((n) => ({ id: n.id, was: n.value, now: value(n) }));
  const changed = () => [...all.values()].some((n) => value(n) !== n.value);
  function input(n) {
    const its = el("input", { value: words.get(n.id) ?? String(n.value), inputMode: "decimal", autocomplete: "off", oninput: () => { words.set(n.id, its.value); soon(); } });
    inputs.set(n.id, its);
    return el("label", { className: "amount" }, n === main ? "The number" : n.name, el("span", { className: "typed" }, its, n.unit ? ` ${n.unit}` : ""));
  }
  /* Worked out a moment after the last key, so a number half typed is not. */
  function soon() { shown = null; clearTimeout(waits); turn++; waits = setTimeout(work, PAUSE); does.replaceChildren(...(wrong() ? [notANumber()] : changed() ? [el("p", { className: "quiet", textContent: "Working out what it does…" })] : [])); }
  const notANumber = () => el("p", { className: "bad", textContent: `"${words.get(wrong().id)}" is not a number. Type digits only, such as ${wrong().value}.` });
  async function work() {
    if (wrong()) return;
    const mine = ++turn, of = asked();
    try {
      const it = await tries(of);
      if (mine !== turn) return;
      for (const n of it.beside) if (!all.has(n.id)) { all.set(n.id, n); others.append(input(n)); }
      beside.hidden = all.size < 2;
      if ([...words.keys()].some((id) => id !== main.id && all.has(id) && value(all.get(id)) !== all.get(id).value && !of.some((n) => n.id === id))) { beside.open = true; return work(); } // put back after signing in
      shown = { of, mark: it.mark };
      const its = [...it.taken_by.map((c) => readable(c.name)), ...(it.shapes ?? []).map((s) => s.name)], sizes = new Map();
      does.replaceChildren(...(changed() ? whatItDoes(it, sizes) : [el("p", { className: "quiet", textContent: its.length ? `These take it: ${some(its)}.` : "No calculation takes it." })]));
      await measure(it.shapes ?? [], sizes, () => mine === turn);
    } catch (e) { if (mine === turn) does.replaceChildren(el("p", { className: "bad", textContent: e.message })); }
  }
  /* One after the other: the engine answers only the last one asked. What can't be worked out here is no reason not to save. */
  async function measure(shapes, sizes, still) {
    for (const s of shapes) {
      const line = sizes.get(s.id); if (!line) continue;
      const say = (words, how) => { if (still()) Object.assign(line, { className: how, hidden: !words }).replaceChildren(...words); };
      try {
        if (!files.has(s.file)) files.set(s.file, await file(s.file));
        const { sizeWith } = await import("./measuring.js"); if (!still()) return;
        const size = await sizeWith(files.get(s.file), s.moved);
        say(size ? ["Width, depth and height become ", el("strong", { textContent: `${size.map((n) => Number(n.toPrecision(4))).join(" × ")} mm` })] : "", "");
      } catch (e) { if (!e.forThePerson) console.warn(e); say([e.forThePerson ? `It can't be drawn like that. ${e.message}` : "How large it becomes could not be worked out here just now."], e.forThePerson ? "bad" : "quiet"); }
    }
  }
  const first = input(main);
  work();
  const state = {
    get value() { return JSON.stringify({ words: [...words], why: why.value }); },
    set value(v) { const was = JSON.parse(v); for (const [id, t] of was.words) { words.set(id, t); if (inputs.has(id)) inputs.get(id).value = t; } why.value = was.why; soon(); },
    dispatchEvent() {},
  };
  return {
    title: "Change the number", first: inputs.get(main.id), fields: { state },
    shown: [first, beside, does, el("label", {}, "Why it changes, for whoever works on the design next", why)],
    body() {
      const no = (t) => { throw new Error(t); };
      if (wrong()) no(notANumber().textContent);
      if (!changed()) no("Nothing is changed yet: type another number.");
      if (!why.value.trim()) no("Say why it changes.");
      if (!shown) no("What it does is not worked out yet. Look at it here in a moment, then save.");
      return { numbers: shown.of.filter((n) => n.was !== n.now), mark: shown.mark, why: why.value.trim() };
    },
    theirs: () => "The number, or something worked out from it, was changed by somebody else meanwhile.",
  };
}
const some = (names) => (names.length > MOST ? `${names.slice(0, MOST).join(", ")} and ${names.length - MOST} more` : names.join(", "));
const lines = (heading, its, more) => (its.length ? [el("h3", { textContent: heading }), el("ul", { className: "said-so" }, its.slice(0, MOST).map((x) => el("li", {}, x)), its.length > MOST ? el("li", { textContent: `and ${its.length - MOST} more` }) : null), more].filter(Boolean) : []);
/* Whether a result is good is never said: only its reader knows whether "the gust stalls the wing" is to hold.
   `sizes` is given the line of each shape that says how large it becomes, by its id. */
function whatItDoes(it, sizes) {
  const turned = (x) => [el("strong", { textContent: readable(x.what) }), el("span", { className: "quiet", textContent: ` in ${readable(x.name)}` })], yesNo = (m) => ["true", "false"].includes(m.now);
  const moved = it.calculations.filter((c) => !c.not).map((c) => ({ ...c, moved: c.moved.filter((m) => !yesNo(m)) })).filter((c) => c.moved.length), not = it.calculations.filter((c) => c.not);
  const shapes = (it.shapes ?? []).filter((s) => s.moved.length), stays = (it.shapes ?? []).filter((s) => s.not);
  for (const s of shapes) sizes.set(s.id, el("p", { className: "quiet", textContent: "Working out how large it becomes…" }));
  const nothing = !moved.length && !it.no_longer.length && !it.holds_now.length && !not.length;
  return [
    ...lines("No longer holds", it.no_longer.map(turned)), ...lines("Holds now, and did not", it.holds_now.map(turned)),
    ...moved.flatMap((c) => [el("h3", { textContent: readable(c.name) }), el("ul", { className: "said-so" }, c.moved.slice(0, MOST).map((m) => el("li", {}, `${readable(m.what)}: ${m.was} → `, el("strong", { textContent: m.now })))),
      c.behind.length ? el("p", { className: "quiet", textContent: `It stands behind: ${some(c.behind.map((b) => b.name))}` }) : null]),
    ...shapes.flatMap((s) => [el("h3", { textContent: `The shape ${s.name}` }), el("ul", { className: "said-so" }, s.moved.map((m) => el("li", {}, `${readable(m.name)}: ${m.was} → `, el("strong", { textContent: m.now })))), sizes.get(s.id)]),
    nothing ? el("p", { textContent: it.taken_by.length ? "Nothing that is worked out from it moves." : "No calculation takes it." }) : null,
    ...lines("Could not be worked out again", not.map((c) => [el("strong", { textContent: readable(c.name) }), `: ${c.not}`]), el("p", { className: "quiet", textContent: "They stay as they were, and the next chat is told." })),
    ...lines("Shapes that do not follow", stays.map((s) => [el("strong", { textContent: s.name }), `: ${s.not}`]), el("p", { className: "quiet", textContent: "They stay as they were, and the next chat is told." })),
    ...lines("Its own words become", it.words.map((w) => w.now)),
    ...lines("These still say the old number", it.says_old.map((n) => n.name), el("p", { className: "quiet", textContent: "They stay as they are, and the next chat goes through them with you." })),
    ...lines("Made with the old number", it.made.map((n) => n.name)),
  ].filter(Boolean);
}
