/* The third view of a drawing that is not in flo2 yet, Shapes: each of its parts is built up from boxes, cylinders and holes, with the mouse or
   by typing. Fetched only when a person opens it, and the libraries for shapes with it. A part's shape stands in its box in the drawing
   (`shape`), so undo, keeping it in this browser and saving are the drawing's own; page/solids.js says what a shape is. Once the design is in
   flo2 each shape is a file, and its sizes are changed like any other's (numbers.js). */
import { KINDS, MOST, newBox, nameOf, partsIn } from "./designs.js";
import { MOST_PIECES, FARTHEST, across, another, kept, lay, newPiece, placeOf, pull, putAt, resize, room, round, stepsOf, without } from "./solids.js";
import { typedNumber } from "./steps.js";
import { startEngine } from "./ask-engine.js";
import { showMade } from "./shape.js";
import { hold } from "./hands.js";
import { $, el, button, list, say, sizeWords } from "./common.js";

const ADD = [["box", "join", "Box"], ["round", "join", "Cylinder"], ["round", "cut", "Round hole"], ["box", "cut", "Square hole"]];
const AXES = ["Left to right", "Front to back", "Upright"], SIDES = [["Width", "width"], ["Depth", "depth"], ["Height", "height"]];

/* `design()`: the drawing; `system()`: its one box; `shut()`: nothing can be changed now; `typed()`: keep it; `step()`: one step for undo;
   `save()`: into flo2; `toPart(id)`: that part's box in the drawing. */
export function shapesOf({ box, design, system, shut, typed, step, save, toPart }) {
  const engine = startEngine();
  let on = false, view, hands, told = null, wrong = "", part = null, piece = null, was = null, all = [], from = [];
  const parts = () => partsIn(design().top).filter((b) => b !== system()), made = () => parts().filter((b) => b.shape);
  const here = () => parts().find((b) => b.id === part), one = () => here()?.shape?.pieces.find((p) => p.id === piece);
  const nothing = el("p", { textContent: "Press Box or Cylinder to start a part. Then drag it, pull its sides, add to it and cut holes in it." });
  const note = el("p", { role: "status" });
  const words = (n) => String(kept(n));

  /* ---- the picture ---- */
  async function follow() {
    all = made().map((b) => ({ id: b.id, pieces: b.shape.pieces }));
    if (!all.length) { hands?.close(); view?.close(); view = hands = undefined; told = null; wrong = ""; box.replaceChildren(nothing); tell(); return; }
    const asked = stepsOf(all);
    let out; try { out = await engine.make({ steps: asked.steps }); } catch (e) { if (!on) return; if (!e.forThePerson) throw e; wrong = e.message; tell(); return; }
    if (!out || !on) return;
    try {
      if (view) view.change(out);
      else {
        view = showMade(box, out, "The shapes of this drawing. Arrow keys turn them, + and - bring them closer and further away. All of it can also be typed in the details beside it.");
        hands = hold(view, { pieceAt: (body, triangle) => from[told.bodies[body].of[triangle]]?.piece ?? null, onPick, onHold() { was = structuredClone(one()); }, onMove, onPull, onLeave() { was = null; step(); show(); }, onDelete: takeOut });
      }
      wrong = "";
    } catch (e) { if (!e.forThePerson) throw e; wrong = out.volume > 0 ? e.message : `All of it is cut out, so nothing is left to show.${view ? " The picture is the one before." : ""}`; if (!view) box.replaceChildren(nothing); tell(); return; }
    told = out; from = asked.from;
    const its = room(all.flatMap((p) => p.pieces)), wide = Math.max(...its[1].map((n, k) => n - its[0][k]));
    hands.floor(its, round(wide / 10)); hold_();
    tell();
  }
  /* What the person did there. The piece follows at once, and the shape as soon as it is worked out. */
  function pieceMoved() { typed(); hold_(); fill(); follow(); }
  const hold_ = () => hands?.piece((!shut() && one()) || null); // nothing to hold on to while nothing can be changed
  function onPick(id) { step(); piece = id; part = id ? all.find((p) => p.pieces.some((x) => x.id === id))?.id ?? null : null; show(); }
  /* To a round place, or level with a side or the middle of something else that is near it. */
  const others = (k) => all.flatMap((p) => p.pieces).filter((p) => p.id !== piece).map((p) => [p.at[k], p.at[k] + p.size[k] / 2, p.at[k] + p.size[k]]);
  const nearest = (to, some, step) => { const best = some.reduce((a, b) => (Math.abs(b - to) < Math.abs(a - to) ? b : a), Infinity); return Math.abs(best - to) < step * 0.75 ? best : Math.round(to / step) * step; };
  const within = (n) => Math.min(FARTHEST, Math.max(-FARTHEST, n));
  function onMove(by, step) {
    const p = one(); if (!p || !was || shut()) return;
    p.at = [...was.at];
    by.forEach((d, k) => {
      if (!d) return;
      const start = placeOf(was)[k], low = was.at[k], size = was.size[k], off = start - low;
      const level = others(k).flatMap(([a, m, b]) => [a, b, a - size, b - size, m - size / 2]).map((at) => at + off);
      putAt(p, k, within(nearest(start + d, level, step)));
    });
    pieceMoved();
  }
  function onPull(k, far, to, step) {
    const p = one(); if (!p || !was || shut()) return;
    Object.assign(p, structuredClone({ at: was.at, size: was.size })); pull(p, k, far, within(nearest(to, others(k).flatMap(([a, , b]) => [a, b]), step)), Math.min(step, was.size[k]));
    pieceMoved();
  }

  /* ---- adding and taking away ---- */
  function add(kind, does) {
    if (shut()) return;
    step();
    let b = here();
    if (does === "cut" && !b?.shape) { say("A hole is cut out of a part: pick a part first."); return; }
    if (!b) { const inside = system().inside.boxes; b = { ...newBox("part", ...freePlace(inside)) }; inside.push(b); part = b.id; }
    if (b.shape?.pieces.length >= MOST_PIECES) { say(`A part has at most ${MOST_PIECES} pieces here.`); return; }
    const p = newPiece(kind, does, b.shape?.pieces ?? [], made().filter((x) => x !== b).flatMap((x) => x.shape.pieces)), first = !b.shape;
    if (first) b.shape = { pieces: [p] }; else b.shape.pieces.push(p);
    piece = p.id; changed(first && !b.name.trim() ? "part" : "").then(() => { if (hands && one() && !hands.sees(one())) view.look("here"); });
  }
  /* In rows, under what is there: a person who opens the drawing finds them side by side. */
  function freePlace(boxes) { for (let i = 0; ; i++) { const x = (i % 4) * 300, y = Math.floor(i / 4) * 200; if (!boxes.some((b) => Math.abs((b.x ?? 0) - x) < 260 && Math.abs((b.y ?? 0) - y) < 170)) return [x, y]; } }
  function changed(focus) { typed(); step(); return show({ focus }); }
  function takeOut() {
    const b = here(); if (!b || !piece || shut()) return;
    step();
    const rest = without(b.shape, piece); if (rest) b.shape = rest; else delete b.shape;
    piece = null; changed();
    if (!rest) say(`"${nameOf(b)}" has no shape now. It is still a part of the drawing.`);
  }

  /* ---- the panel ---- */
  let fills = [];
  /* Each place to type a number shows what is there now, but never under a person's typing. */
  const fill = () => { for (const f of fills) f(); };
  function size(label, now, set, { least = -FARTHEST } = {}) {
    const input = el("input", { inputMode: "decimal", autocomplete: "off", readOnly: shut(), oninput() {
      const v = typedNumber(input.value, "mm"), bad = v === null || !(v >= least) || Math.abs(v) > FARTHEST;
      input.setAttribute("aria-invalid", bad); at.textContent = bad ? (v === null ? "A size, such as 12 or 1.2 cm" : v < least ? "More than nothing" : "Too far") : "";
      if (bad) return;
      set(kept(v)); typed(); hold_(); fill(); follow();
    }, onchange() { step(); input.value = words(now()); input.removeAttribute("aria-invalid"); at.textContent = ""; } }), at = el("span", { className: "bad" });
    const put = () => { if (document.activeElement !== input && input.value !== words(now())) input.value = words(now()); };
    fills.push(put); put();
    return el("label", { className: "mm" }, label, input, at);
  }
  const three = (...them) => el("div", { className: "three" }, ...them);
  function piecePanel(p) {
    const is = p.kind === "box", [a] = is ? [0] : across(p.along), name = el("input", { value: p.name, readOnly: shut(), maxLength: MOST.name, oninput() { p.name = name.value; typed(); for (const b of $("panel").querySelectorAll(`[data-piece="${p.id}"]`)) b.textContent = pieceWords(p); }, onchange: step });
    const least = 0.001, now = () => one() ?? p;
    return [
      el("h3", { textContent: p.does === "cut" ? "What is cut out" : "This piece" }),
      el("label", {}, "Its name", name),
      is ? three(...SIDES.map(([label], k) => size(label, () => now().size[k], (v) => resize(now(), k, v), { least })))
        : [three(size("Across", () => now().size[a], (v) => resize(now(), a, v), { least }), size("Long", () => now().size[now().along], (v) => resize(now(), now().along, v), { least })),
          el("label", {}, "Which way it goes", el("select", { disabled: shut(), onchange: (e) => { lay(now(), Number(e.target.value)); changed(); } }, AXES.map((t, k) => new Option(t, k, false, k === p.along))))],
      el("p", { className: "quiet of", textContent: is ? "Its lowest corner stands at" : `The middle of its ${["left", "front", "lower"][p.along]} end stands at` }),
      three(...["Right", "Back", "Up"].map((label, k) => size(label, () => placeOf(now())[k], (v) => putAt(now(), k, v)))),
      shut() ? null : el("div", { className: "actions" }, button("Another like it", () => { const b = here(); if (b.shape.pieces.length >= MOST_PIECES) { say(`A part has at most ${MOST_PIECES} pieces here.`); return; } step(); const next = another(p, b.shape.pieces); b.shape.pieces.push(next); piece = next.id; changed(); }), button("Take it out", takeOut)),
    ];
  }
  const pieceWords = (p) => `${p.name.trim() || "Unnamed"}${p.does === "cut" ? " (cut out)" : ""}`;
  function partPanel(b) {
    const name = el("input", { value: b.name, readOnly: shut(), maxLength: MOST.name, className: "part", oninput() { b.name = name.value; typed(); }, onchange: step });
    const text = el("textarea", { value: b.text, rows: 2, readOnly: shut(), maxLength: MOST.text, oninput() { b.text = text.value; typed(); }, onchange: step });
    return [
      el("h2", { textContent: "Part" }), el("label", {}, "Name", name), el("label", {}, KINDS.part.asks, text), about,
      b.shape ? [el("h3", { textContent: "Its pieces" }), list(b.shape.pieces.map((p) => { const it = button(pieceWords(p), () => { step(); piece = p.id === piece ? null : p.id; show(); }, { ariaPressed: String(p.id === piece) }); it.dataset.piece = p.id; return it; }))]
        : el("p", { className: "quiet", textContent: "It has no shape yet. Press Box or Cylinder to give it one." }),
      one() ? piecePanel(one()) : null,
      el("div", { className: "actions" }, button("All parts", () => onPick(null)), button("Its box in the drawing", () => toPart(b.id))),
    ];
  }
  function overview() {
    const with_ = made(), rest = parts().filter((b) => !b.shape), to = (b) => button(nameOf(b), () => { step(); part = b.id; piece = b.shape?.pieces[0].id ?? null; show(); });
    return [
      el("h2", { textContent: "Shapes" }),
      el("p", { className: "quiet", textContent: "Build each part from boxes and cylinders, and cut holes in them. Every part here is also a box in the drawing, and the shapes are saved with it. A shape says how large something is and where, not what it is for: a chat will ask you that." }),
      with_.length ? [el("h3", { textContent: "Parts with a shape" }), list(with_.map(to))] : null,
      rest.length ? [el("h3", { textContent: "Parts without one" }), list(rest.map(to))] : null,
    ];
  }
  /* What the shape comes to, told anew after each change, touching nothing a person may be typing in. */
  const about = el("div");
  function tell() {
    const b = here(), i = all.findIndex((p) => p.id === part), body = told?.bodies[i], out = [];
    if (wrong) out.push(el("p", { className: "bad", textContent: wrong }));
    else if (b?.shape && body) {
      const its = room([{ does: "join", ...span(body.at) }]);
      if (!body.at.length) out.push(el("p", { className: "bad", textContent: "Nothing is left of it: all of it is cut out." }));
      else out.push(el("p", {}, "Width, depth and height: ", el("strong", { textContent: sizeWords(its[1].map((n, k) => n - its[0][k]), 1) })), el("p", { className: "quiet of", textContent: `Its volume: ${volume(body.volume)}` }));
      if (body.loose > 1) out.push(el("p", { className: "bad", textContent: `It is in ${body.loose} pieces that do not touch.` }));
      for (const n of told.idle) if (from[n]?.part === part) { const p = b.shape.pieces.find((x) => x.id === from[n].piece); if (p) out.push(el("p", { className: "bad", textContent: p.does === "cut" ? `"${p.name}" cuts nothing out: there is nothing of the part where it is.` : `"${p.name}" adds nothing: it is all inside the rest.` })); }
    }
    about.replaceChildren(...out);
    looks.hidden = !view; note.textContent = b ? "" : wrong;
  }
  const span = (at) => { const lo = [Infinity, Infinity, Infinity], hi = lo.map((n) => -n); for (let i = 0; i < at.length; i++) { const k = i % 3; if (at[i] < lo[k]) lo[k] = at[i]; if (at[i] > hi[k]) hi[k] = at[i]; } return { at: lo, size: hi.map((n, k) => n - lo[k]) }; };
  const volume = (mm3) => (mm3 >= 1e8 ? `${Number((mm3 / 1e9).toPrecision(4))} m³` : mm3 >= 1000 ? `${Number((mm3 / 1000).toPrecision(4))} cm³` : `${Number(mm3.toPrecision(4))} mm³`);
  const looks = el("div", { hidden: true }, el("div", { className: "actions" }, [["Front", "front"], ["Side", "side"], ["Top", "top"], ["From a corner", "corner"]].map(([t, side]) => button(t, () => view.look(side)))),
    el("p", { className: "quiet", textContent: "Press a piece to pick it. Then drag it over the floor, lift it by its arrow, or pull a handle on one of its sides. Drag anywhere else to turn the picture, scroll to come closer, and drag with the right button to move it." }));

  function palette() {
    const b = here(), off = shut();
    $("palette").replaceChildren(el("h2", { textContent: !b ? "New part" : b.shape ? "Join to it" : "Give it a shape" }), ...ADD.filter(([, does]) => does === "join").map(add_), ...(b?.shape ? [el("h2", { textContent: "Cut out of it" }), ...ADD.filter(([, does]) => does === "cut").map(add_)] : []), ...(b ? [button("New part", () => onPick(null), { disabled: off })] : []));
    function add_([kind, does, label]) { const it = button(label, () => add(kind, does), { disabled: off }); it.style.setProperty("--kind", does === "cut" ? "#d98a5c" : KINDS.part.color); return it; }
  }
  function show({ focus } = {}) {
    if (!here()) part = piece = null;
    if (!one()) piece = null;
    fills = [];
    palette();
    $("panel").replaceChildren(...[here() ? partPanel(here()) : [...overview(), note], looks, shut() ? null : el("div", { className: "actions" }, button("Save to flo2", save, { className: "main" }))].flat(9).filter((n) => n != null));
    tell(); hold_();
    if (focus === "part") $("panel").querySelector("input.part")?.focus();
    return follow();
  }
  return {
    /* Into the view, or anew when the drawing is another, as after undo. `at`: the part to begin with. */
    show({ at } = {}) { on = true; if (at && at !== part) { part = at; piece = null; } show(); },
    leave() { on = false; engine.stop(); hands?.close(); view?.close(); view = hands = undefined; told = null; box.replaceChildren(); },
    get view() { return view; }, get hands() { return hands; }, get part() { return part; }, get piece() { return piece; }, get told() { return told && { volumes: told.bodies.map((b) => b.volume), idle: told.idle.length }; },
  };
}
