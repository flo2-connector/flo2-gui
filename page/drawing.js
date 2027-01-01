/* The drawing part: the only file that touches litegraph.js. It knows boxes, boxes inside boxes, wires and their order, and nothing
   about designs; colours, shapes and names are handed to it.

   IT TELLS THE PAGE ONLY WHAT A PERSON DID, NEVER WHAT IT DID ITSELF. The library reports both through the same callbacks, and
   passing its own on made the page rebuild the side panel under the person's typing (found by hand, 2026-12-24). So everything
   this file does to the library goes through ours(), and the library's callbacks are not heard inside it.

   It changes nothing in a level but where the boxes sit. Everything else is the page's to do: it changes the level, then calls
   show() when boxes or wires came or went, or redress() when only words did. viewOnly is for a phone: fingers, and no changing.
   A box may come without x and y, when nobody has placed it: place() gives it one.

   A level is { boxes: [{ id, kind, name, text, x, y, inside? }], wires: [{ id, from, to, name, flow, color?, mark?, dashed? }], lines?, down? },
   `mark` being a word to draw on the wire itself. With `lines`, [{ label, ids }, { label, ids }], its boxes stand in two lines in that
   order, joined by the wires from the first to the second: two rows when it is `down`, or else two columns. lineUp() places them.
   What is picked is { boxes: [id, ...] }, { wire: id } or null. */

const { LiteGraph, LGraph, LGraphCanvas } = window;
const TITLE = 30, SLOT = 20, WIDTH = 230, LINE = 17, FONT = "13px system-ui, sans-serif", TITLE_FONT = "600 14px system-ui, sans-serif", FAR_FONT = "600 23px system-ui, sans-serif";
const SHAPES = { square: LiteGraph.BOX_SHAPE, round: LiteGraph.ROUND_SHAPE, cut: LiteGraph.CARD_SHAPE };

/* The colours of the drawing itself, for a page that hands in none. `title` stands on a kind's own colour, `far` and `words` on `box`;
   `edged` is whether a wire has a dark edge, which a dark ground needs. */
const LOOK = { ground: "#1a1c1b", dots: "#383d3a", label: "#a9aca6", box: "#2e3331", title: "#ecebe6", far: "#ecebe6", words: "#c9cbc5", wire: "#7fa89c", off: "#6d736f", bright: "#ffffff", edged: true };

function fitted(ctx, text, width) {
  if (ctx.measureText(text).width <= width) return text;
  let low = 0, high = text.length;
  while (low < high) { const m = (low + high + 1) >> 1; if (ctx.measureText(text.slice(0, m) + "…").width <= width) low = m; else high = m - 1; }
  return text.slice(0, low).trimEnd() + "…";
}
function wrapped(ctx, text, width, most) {
  const lines = [];
  let line = "";
  for (const word of (text || "").split(/\s+/).filter(Boolean)) {
    const next = line ? line + " " + word : word;
    if (line && ctx.measureText(next).width > width) { lines.push(line); line = word; } else line = next;
    if (lines.length > most) break;
  }
  if (line) lines.push(line);
  if (lines.length > most) { lines.length = most; lines[most - 1] += " …"; }
  return lines.map((l) => fitted(ctx, l, width));
}

function Box() { this.resizable = false; }
Box.title = "Box";
Box.prototype.collapse = () => {}; // the library folds a box up when its corner is clicked
/* Many boxes in two lines are seen from afar, too small to read what is on them: there the name takes the whole box. */
const fromAfar = (node) => node.farName && node.view.ds.scale < 0.75;
Box.prototype.getTitle = function () { return fromAfar(this) ? "" : this.title; };
Box.prototype.onDrawForeground = function (ctx, view) {
  if (!this.lines) return;
  ctx.textAlign = "left";
  if (fromAfar(this)) {
    ctx.font = FAR_FONT; ctx.fillStyle = this.look.far;
    this.farName.forEach((t, i) => ctx.fillText(t, this.horizontal ? 12 : 24, this.size[1] / 2 + 27 * (i - (this.farName.length - 1) / 2) + 6));
    this.namesDrawn = true;
    return;
  }
  if (view.ds.scale < 0.5) { // zoomed out, the library leaves the names off
    ctx.font = "600 17px system-ui, sans-serif"; ctx.fillStyle = this.look.title;
    ctx.fillText(this.title, TITLE, -9, WIDTH - TITLE - 8);
    this.namesDrawn = true;
  }
  ctx.font = FONT; ctx.fillStyle = this.look.words;
  this.lines.forEach((t, i) => ctx.fillText(t, 12, this.textTop + LINE * (i + 1)));
};
/* The mark in a box's corner says what kind it is without its colour, and is filled when there is something inside. */
Box.prototype.onDrawTitleBox = function (ctx, height) {
  const x = height / 2, y = -height / 2;
  ctx.strokeStyle = ctx.fillStyle = this.look.title; ctx.lineWidth = 1.6;
  ctx.beginPath();
  if (this.kindShape === "round") { ctx.arc(x, y - 4, 3.4, 0, 7); ctx.moveTo(x + 6, y + 7); ctx.arc(x, y + 7, 6, 0, Math.PI, true); }
  else if (this.kindShape === "cut") { ctx.arc(x, y, 6, 0, 7); ctx.moveTo(x - 6, y); ctx.lineTo(x + 6, y); ctx.moveTo(x + 3, y); ctx.ellipse(x, y, 3, 6, 0, 0, 7); }
  else { ctx.rect(x - 6, y - 6, 12, 12); if (this.holdsSome) ctx.rect(x - 2.5, y - 2.5, 5, 5); }
  ctx.stroke();
};
LiteGraph.registerNodeType("flo2/box", Box);

/* kinds: { id: { shape: "square" | "round" | "cut", color } }; nameOf(box) and wireName(wire, into) give the words to draw, `into` at the
   end the wire goes to; leadsOn(box) whether there is more behind a box than what is drawn inside it; look: colours in place of LOOK's.
   onJoin(fromId, toId), onMoved(), onPick(picked), onOpen(id), onBlank(x, y) and onDelete() each say what a person did. */
export function createDrawing(canvas, { kinds, nameOf, wireName, leadsOn = () => false, viewOnly: byFinger, look: own, onJoin, onMoved, onPick, onOpen, onBlank, onDelete }) {
  const look = { ...LOOK, ...own };
  LiteGraph.pointerevents_method = "mouse"; // the library's pointer mode never reports a double-click
  LiteGraph.release_link_on_empty_shows_menu = false;
  Object.assign(LiteGraph, { NODE_TITLE_COLOR: look.title, NODE_SELECTED_TITLE_COLOR: look.title, NODE_BOX_OUTLINE_COLOR: look.bright, NODE_DEFAULT_BGCOLOR: look.box, NODE_TEXT_COLOR: look.words, NODE_TITLE_HEIGHT: TITLE, NODE_SLOT_HEIGHT: SLOT });
  const graph = new LGraph();
  const view = new LGraphCanvas(canvas, graph, { skip_events: true, skip_render: true });
  let level = { boxes: [], wires: [] }, picked = null, busy = 0, mayChange = !byFinger, moves = () => !byFinger, joins = () => ({ in: true, out: true });
  const nodes = new Map();

  function ours(work) { busy++; try { return work(); } finally { busy--; } }

  Object.assign(view, {
    background_image: null, clear_background_color: look.ground, show_info: false, render_canvas_border: false, render_connections_border: look.edged,
    allow_searchbox: false, allow_reconnect_links: false, render_link_tooltip: false, default_link_color: look.wire, round_radius: 12,
    title_text_font: TITLE_FONT, inner_text_font: FONT,
    processContextMenu() {}, copyToClipboard() {}, pasteFromClipboard() {}, processDrop() {}, showLinkMenu() {},
    deleteSelectedNodes: () => onDelete(),
    onDrawBackground: dots,
  });
  view.ds.min_scale = 0.2; view.ds.max_scale = 3;

  /* Sharp on a high-density screen: the library itself takes one canvas pixel for one page pixel. */
  let density = 1;
  view.ds.toCanvasContext = function (ctx) {
    ctx.scale(this.scale * density, this.scale * density);
    ctx.translate(this.offset[0], this.offset[1]);
  };
  view.ds.computeVisibleArea = function () {
    this.visible_area.set([-this.offset[0], -this.offset[1], canvas.clientWidth / this.scale, canvas.clientHeight / this.scale]);
  };
  function resize() {
    density = window.devicePixelRatio || 1;
    view.resize(Math.round(canvas.clientWidth * density), Math.round(canvas.clientHeight * density));
    view.draw(true, true);
  }
  const sized = new ResizeObserver(resize);
  sized.observe(canvas);

  /* Which side of a box wires leave from, and which they come in at. */
  const ways = () => (level.down ? [LiteGraph.DOWN, LiteGraph.UP] : [LiteGraph.RIGHT, LiteGraph.LEFT]);

  function dots(ctx, area) {
    for (const { label, at } of level.lines || []) {
      if (!at) continue;
      ctx.font = `600 ${Math.max(15, 13 / view.ds.scale)}px system-ui, sans-serif`; ctx.fillStyle = look.label; ctx.textAlign = "left"; ctx.textBaseline = at.below ? "top" : "alphabetic";
      ctx.fillText(label, at.x, at.y);
      ctx.textBaseline = "alphabetic";
    }
    if (view.ds.scale < 0.5) return;
    ctx.fillStyle = look.dots;
    for (let x = Math.floor(area[0] / 40) * 40; x < area[0] + area[2]; x += 40)
      for (let y = Math.floor(area[1] / 40) * 40; y < area[1] + area[3]; y += 40) ctx.fillRect(x, y, 1.5, 1.5);
  }

  /* Which way things flow: one arrow in the middle of the wire, or one near each end for both ways. The library's own arrows point
     only up or down. */
  const drawWire = view.renderLink, drawWires = view.drawConnections;
  let marks = [];
  /* The marks on wires come after all the wires, so none runs over one. */
  view.drawConnections = function (ctx) {
    marks = [];
    drawWires.call(this, ctx);
    const size = Math.max(13, 11 / view.ds.scale), some = marks.some((m) => m.bright);
    ctx.save();
    ctx.font = `600 ${size}px system-ui, sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.lineWidth = 1.5;
    for (const { mark, at: [x, y], bright, color } of marks.sort((a, b) => !!a.bright - !!b.bright)) {
      const w = ctx.measureText(mark).width + size;
      ctx.fillStyle = look.ground; ctx.strokeStyle = bright ? look.bright : color;
      ctx.beginPath(); ctx.rect(x - w / 2, y - size * 0.8, w, size * 1.6); ctx.fill(); ctx.stroke();
      ctx.fillStyle = some && !bright ? look.label : look.far; ctx.fillText(mark, x, y);
    }
    ctx.restore();
  };
  view.renderLink = function (ctx, a, b, link, skipBorder, flow, color, startDir, endDir, lines) {
    const bright = link && view.highlighted_links[link.id];
    ctx.save();
    if (level.lines && !bright && Object.keys(view.highlighted_links).length) ctx.globalAlpha = 0.25; // among many, those of what is picked stand out
    if (link?.wire?.dashed) ctx.setLineDash([9, 7]);
    /* The library draws what is picked in white, whatever the ground: so it is told of nothing picked, and given the colour. */
    const lit = view.highlighted_links;
    view.highlighted_links = {};
    drawWire.call(this, ctx, a, b, link, skipBorder, flow, bright ? look.bright : color, startDir, endDir, lines);
    view.highlighted_links = lit;
    ctx.restore();
    /* Between two rows, near the end it goes to, where the wires are apart. */
    if (link && link.wire && link.wire.mark) marks.push({ mark: link.wire.mark, at: this.computeConnectionPoint(a, b, level.down ? 0.8 : 0.5, startDir, endDir), bright, color: link.color || view.default_link_color });
    if (!link || !link.wire) return; // still being drawn by hand
    const from = startDir || LiteGraph.RIGHT, to = endDir || LiteGraph.LEFT;
    const arrow = (at, back) => {
      const p = this.computeConnectionPoint(a, b, at - 0.01, from, to), q = this.computeConnectionPoint(a, b, at + 0.01, from, to);
      ctx.save();
      ctx.translate((p[0] + q[0]) / 2, (p[1] + q[1]) / 2);
      ctx.rotate(Math.atan2(q[1] - p[1], q[0] - p[0]) + (back ? Math.PI : 0));
      ctx.beginPath(); ctx.moveTo(11, 0); ctx.lineTo(-7, -8); ctx.lineTo(-7, 8); ctx.closePath();
      ctx.fillStyle = bright ? look.bright : view.default_link_color; ctx.fill();
      ctx.lineWidth = 1.5; ctx.strokeStyle = look.ground; ctx.stroke();
      ctx.restore();
    };
    if (link.wire.flow === "both") { arrow(0.2, true); arrow(0.8, false); }
    else if (link.wire.flow === "forward" || link.wire.flow === "back") arrow(0.5, link.wire.flow === "back");
  };

  const wiresInto = (box) => level.wires.filter((w) => w.to === box.id);
  const wiresOutOf = (box) => level.wires.filter((w) => w.from === box.id);

  /* The words on a box and beside its points. */
  function dress(node) {
    const box = node.box, ctx = view.ctx;
    ctx.font = TITLE_FONT;
    node.title = fitted(ctx, nameOf(box), WIDTH - TITLE - 8);
    node.holdsSome = !!(box.inside && box.inside.boxes.length) || leadsOn(box);
    ctx.font = FONT;
    for (const [slots, into] of [[node.inputs, true], [node.outputs, false]]) for (const slot of slots || []) slot.label = slot.wire ? fitted(ctx, wireName(slot.wire, into), WIDTH / 2 - 28) : "＋";
    node.lines = wrapped(ctx, box.text, WIDTH - 24, 4);
    node.textTop = (level.down ? 0 : Math.max((node.inputs || []).length, (node.outputs || []).length) * SLOT) + 8; // points on the upper and lower edge take no room beside the words
    node.size = [WIDTH, node.textTop + node.lines.length * LINE + 12];
    if (level.lines) { ctx.font = FAR_FONT; node.farName = wrapped(ctx, nameOf(box), WIDTH - (level.down ? 24 : 48), 3); node.size[1] = Math.max(node.size[1], 27 * node.farName.length + 14); }
  }

  /* Draw the level again from what it now holds. */
  function show() {
    ours(() => {
      view.deselectAllNodes();
      const lastClick = view.last_mouseclick; // clear() forgets it, and the library needs it when the mouse comes up
      graph.clear();
      graph.attachCanvas(view);
      view.last_mouseclick = lastClick;
      nodes.clear();
      for (const box of level.boxes) {
        const node = LiteGraph.createNode("flo2/box"), kind = kinds[box.kind];
        Object.assign(node, { box, view, look, horizontal: !!level.down, color: kind.color, shape: SHAPES[kind.shape], kindShape: kind.shape, pos: [box.x, box.y] });
        const point = (add, wire) => node[add]("", "wire", { wire, color_on: view.default_link_color, color_off: look.off });
        for (const w of wiresInto(box)) point("addInput", w);
        for (const w of wiresOutOf(box)) point("addOutput", w);
        const { in: into, out } = mayChange ? joins(box) : {}; // the empty points a new wire is drawn from
        if (into) point("addInput", null);
        if (out) point("addOutput", null);
        dress(node);
        graph.add(node, true);
        nodes.set(box.id, node);
      }
      for (const wire of level.wires) {
        const a = nodes.get(wire.from), b = nodes.get(wire.to);
        a.connect(a.outputs.findIndex((s) => s.wire === wire), b, b.inputs.findIndex((s) => s.wire === wire)).wire = wire;
        if (wire.color) linkOf(wire.id).color = wire.color;
      }
      if (picked) {
        picked = picked.wire ? (level.wires.some((w) => w.id === picked.wire) ? picked : null) : pickOf(picked.boxes.filter((id) => nodes.has(id)));
        mark();
      }
      /* clear() empties the list that clicks are looked up in, and the area it is made from: a click before the next redraw would
         find no box. */
      view.ds.computeVisibleArea();
      view.computeVisibleNodes(null, view.visible_nodes);
    });
    view.setDirty(true, true);
  }

  const pickOf = (ids) => (ids.length ? { boxes: ids } : null);
  const linkOf = (wireId) => Object.values(graph.links).find((l) => l && l.wire.id === wireId);
  function mark() {
    ours(() => {
      view.deselectAllNodes();
      if (picked && picked.boxes) view.selectNodes(picked.boxes.map((id) => nodes.get(id)));
      if (picked && picked.wire) view.highlighted_links = { [linkOf(picked.wire).id]: true };
    });
    view.setDirty(true, true);
  }
  function personPicked(next) {
    if (JSON.stringify(next) === JSON.stringify(picked)) return;
    picked = next;
    mark();
    onPick(picked);
  }

  /* The library lets go of everything before it picks the next box, and says both. Hear only where it ends up. */
  let waiting = false;
  view.onSelectionChange = () => {
    if (busy || waiting) return;
    waiting = true;
    queueMicrotask(() => {
      waiting = false;
      const ids = Object.values(view.selected_nodes).map((n) => n.box.id);
      if (ids.length || !(picked && picked.wire)) personPicked(pickOf(ids));
    });
  };

  /* Pressing on one of several picked boxes keeps them all, so they can be moved together; let go of without moving, it is the one
     picked. The library would drop the others at once. */
  const nodePressed = view.processNodeSelected;
  let oneOfSeveral = null;
  view.processNodeSelected = function (node, e) {
    if (node.is_selected && !e.shiftKey && Object.keys(view.selected_nodes).length > 1) oneOfSeveral = { node, x: node.pos[0], y: node.pos[1] };
    else nodePressed.call(this, node, e);
  };

  /* The library moves boxes itself; where they came to rest is read back once it is done. */
  graph.onAfterChange = () => {
    if (!busy && readPlaces()) onMoved();
  };
  function readPlaces() {
    let moved = false;
    for (const { box, pos } of nodes.values()) {
      const x = Math.round(pos[0]), y = Math.round(pos[1]);
      if (x !== box.x || y !== box.y) { box.x = x; box.y = y; moved = true; }
    }
    return moved;
  }

  /* Boxes along the wires from left to right, as the library does it; and those joined to nothing in rows below, where it would stack
     them all in one column. */
  function tidy() {
    ours(() => graph.arrange(70));
    const joined = new Set(level.wires.flatMap((w) => [w.from, w.to])), all = [...nodes.values()];
    const loose = all.filter((n) => !joined.has(n.box.id)), rest = all.filter((n) => joined.has(n.box.id));
    const down = new Map(); // how far each column is filled, now that the others are out of it
    for (const n of rest.sort((a, b) => a.pos[1] - b.pos[1])) { const [x] = n.pos, y = down.get(x) ?? 0; n.pos = [x, y]; down.set(x, y + n.size[1] + TITLE + 40); }
    const across = Math.max(3, Math.ceil(Math.sqrt(loose.length * 1.5))), left = rest.length ? Math.min(...rest.map((n) => n.pos[0])) : 0;
    let y = rest.length ? Math.max(...down.values()) + 20 : 0;
    for (let i = 0; i < loose.length; i += across) {
      const row = loose.slice(i, i + across);
      row.forEach((n, j) => { n.pos = [left + j * (WIDTH + 50), y]; });
      y += Math.max(...row.map((n) => n.size[1])) + TITLE + 40;
    }
  }

  /* The boxes in their two lines. The shorter line is spread out along the longer one. */
  function inLines() {
    const along = level.down ? 0 : 1, gap = level.down ? 20 : TITLE + 22, all = level.lines.map(({ ids }) => ids.map((id) => nodes.get(id)));
    const long = all.map((line) => line.reduce((sum, n) => sum + n.size[along] + gap, -gap)), most = Math.max(...long);
    const thick = all.map((line) => Math.max(0, ...line.map((n) => n.size[1 - along])));
    /* As far apart as the shape of the window has room for: the steeper the wires, the easier they are told apart. */
    const room = level.down ? (most + 148) * canvas.clientHeight / canvas.clientWidth - thick[0] - thick[1] - 180 : 0;
    const deep = thick[0] + (level.down ? Math.min(Math.max(room, 260), 900) : 190);
    all.forEach((line, i) => {
      const more = (most - long[i]) / (line.length || 1);
      let at = more / 2;
      for (const n of line) { n.pos = level.down ? [at, i * deep] : [i * deep, at]; at += n.size[along] + gap + more; }
      /* Its label stands where no wire runs: above the first row and below the second, or above each column. */
      const below = level.down && i === 1;
      level.lines[i].at = { x: level.down ? 0 : i * deep, y: below ? deep + thick[1] + 22 : -TITLE - 18, below };
    });
  }

  /* Wires are the page's to make, so the library is let make or break one only for us. */
  Box.prototype.onConnectInput = () => busy > 0;
  Box.prototype.disconnectInput = () => false;

  function toLevel(e) {
    const r = canvas.getBoundingClientRect();
    return view.ds.convertCanvasToOffset([e.clientX - r.left, e.clientY - r.top]);
  }
  const boxAt = (p, margin) => graph.getNodeOnPos(p[0], p[1], undefined, margin);
  function wireAt(p) {
    for (const l of Object.values(graph.links)) {
      const a = graph.getNodeById(l.origin_id).getConnectionPos(false, l.origin_slot);
      const b = graph.getNodeById(l.target_id).getConnectionPos(true, l.target_slot);
      for (let t = 0.03; t < 0.98; t += 0.02) {
        const c = view.computeConnectionPoint(a, b, t, ...ways());
        if (Math.hypot(c[0] - p[0], c[1] - p[1]) < 8 / view.ds.scale) return l.wire;
      }
    }
    return null;
  }

  /* Anywhere on a wire picks it; the library only answers on its middle dot. */
  let pressedOn = null, pressedAt = null;
  view.onMouse = (e) => {
    if (e.which !== 1) return false;
    pressedAt = [e.clientX, e.clientY];
    const p = [e.canvasX, e.canvasY];
    const on = boxAt(p, 12);
    pressedOn = on ? "box" : null;
    view.allow_dragnodes = !!on && moves(on.box); // the library asks this only after
    if (pressedOn || e.ctrlKey) return false;
    const wire = wireAt(p);
    if (wire) { pressedOn = "wire"; personPicked({ wire: wire.id }); return true; }
    if (picked && picked.wire) personPicked(null);
    return false;
  };

  /* What is a double-click is for the browser to say, which goes by the person's own setting. The library has a limit of its own, 300 ms by
     the clock when it comes to each press: that lost a slower hand's, and a slow computer's. So to it no press is a second one. */
  const down = view.processMouseDown;
  view.processMouseDown = function (e) {
    this.last_mouseclick = -Infinity;
    const result = down.call(this, e);
    if (this.connecting_node) pressedOn = "point";
    return result;
  };
  canvas.addEventListener("dblclick", (e) => {
    if (!pressedOn && mayChange) onBlank(...toLevel(e));
    const node = pressedOn === "box" && Math.hypot(e.clientX - pressedAt[0], e.clientY - pressedAt[1]) < 8 && boxAt(toLevel(e), 5); // further away, the box was moved
    if (node) onOpen(node.box.id);
  });

  /* A wire let go of over a box joins the two, wherever on the box that is. */
  const up = view.processMouseUp;
  view.processMouseUp = function (e) {
    const start = view.connecting_node, backwards = !!view.connecting_input, one = oneOfSeveral;
    oneOfSeveral = null;
    const result = up.call(this, e);
    if (one && one.node.pos[0] === one.x && one.node.pos[1] === one.y) personPicked({ boxes: [one.node.box.id] });
    if (start) {
      const end = boxAt(toLevel(e), 8);
      if (end && end !== start) onJoin(...(backwards ? [end.box.id, start.box.id] : [start.box.id, end.box.id]));
    }
    return result;
  };

  canvas.addEventListener("wheel", (e) => {
    e.preventDefault();
    const r = canvas.getBoundingClientRect();
    view.ds.changeScale(view.ds.scale * Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)), [e.clientX - r.left, e.clientY - r.top]);
    view.setDirty(true, true);
  }, { passive: false });

  if (byFinger) fingers();
  else {
    view.processMouseWheel = () => {};
    view.options.skip_events = false;
    view.bindEvents();
    canvas.addEventListener("keydown", (e) => { if ((e.key === "Delete" || e.key === "Backspace") && picked && mayChange) { e.preventDefault(); e.stopImmediatePropagation(); onDelete(); } }, true);
  }

  /* Looking only: one finger or the mouse moves, two fingers zoom, a tap picks, a second tap opens. The library has no such zoom. */
  function fingers() {
    const down = new Map();
    let moved = 0, spread = 0, lastTap = -Infinity, lastBox = null;
    const at = (e) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    canvas.addEventListener("pointerdown", (e) => { canvas.setPointerCapture(e.pointerId); down.set(e.pointerId, at(e)); if (down.size === 1) moved = 0; spread = 0; });
    canvas.addEventListener("pointermove", (e) => {
      const old = down.get(e.pointerId);
      if (!old) return;
      const now = at(e);
      down.set(e.pointerId, now);
      moved += Math.hypot(now[0] - old[0], now[1] - old[1]);
      view.ds.offset[0] += (now[0] - old[0]) / down.size / view.ds.scale;
      view.ds.offset[1] += (now[1] - old[1]) / down.size / view.ds.scale;
      if (down.size === 2) {
        const [a, b] = [...down.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
        if (spread) view.ds.changeScale(view.ds.scale * d / spread, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]);
        spread = d;
      }
      view.setDirty(true, true);
    });
    const end = (e) => {
      if (down.delete(e.pointerId) && !down.size && moved < 8 && e.type === "pointerup") {
        const p = toLevel(e), node = boxAt(p), wire = !node && wireAt(p);
        const again = node && node.box === lastBox && e.timeStamp - lastTap < 400; // the taps' own times: a slow phone comes to the second one late
        lastTap = e.timeStamp; lastBox = node && node.box;
        personPicked(node ? { boxes: [node.box.id] } : wire ? { wire: wire.id } : null);
        if (again) onOpen(node.box.id);
      }
      spread = 0;
    };
    canvas.addEventListener("pointerup", end);
    canvas.addEventListener("pointercancel", end);
  }

  /* A story grows and shrinks as it is changed. Whoever has not moved it since it was all shown goes on seeing all of it. */
  let allSeenAt = "";
  const seenAt = () => [view.ds.scale, ...view.ds.offset].join();
  function fit() { fitAll(); allSeenAt = seenAt(); }
  /* What was gone to from a list comes into sight, by as little as it takes. */
  function bringIn(id) {
    const n = nodes.get(id), { scale, offset } = view.ds, pad = 24 / scale;
    if (!n) return;
    [[0, canvas.clientWidth, 0], [1, canvas.clientHeight, TITLE]].forEach(([i, size, above]) => {
      const from = n.pos[i] - above - pad + offset[i], to = n.pos[i] + n.size[i] + pad + offset[i];
      if (from < 0 || to - from > size / scale) offset[i] -= from; else if (to > size / scale) offset[i] -= to - size / scale;
    });
    view.setDirty(true, true);
  }
  function fitAll() {
    resize();
    if (!level.boxes.length) { view.ds.reset(); view.setDirty(true, true); return; }
    const all = [...nodes.values()], pad = level.lines ? 74 : 40, columns = level.lines && !level.down;
    const x0 = Math.min(...all.map((n) => n.pos[0])) - pad, y0 = Math.min(...all.map((n) => n.pos[1])) - TITLE - pad;
    const x1 = Math.max(...all.map((n) => n.pos[0] + n.size[0])) + pad, y1 = Math.max(...all.map((n) => n.pos[1] + n.size[1])) + pad;
    /* Two columns are read from the top down, so only their width has to fit; two rows are read from the left, and never so small that
       nothing on them can be read: what has no room is further right. */
    const s = Math.max(Math.min(canvas.clientWidth / (x1 - x0), columns ? 1.2 : canvas.clientHeight / (y1 - y0), 1.2), level.lines ? 0.4 : view.ds.min_scale);
    view.ds.scale = s;
    view.ds.offset[0] = level.lines && (x1 - x0) * s > canvas.clientWidth ? -x0 : canvas.clientWidth / s / 2 - (x0 + x1) / 2;
    view.ds.offset[1] = columns && (y1 - y0) * s > canvas.clientHeight ? -y0 : canvas.clientHeight / s / 2 - (y0 + y1) / 2;
    view.setDirty(true, true);
  }

  view.startRendering();
  return {
    /* Show another level, or the same one as it was at another time. */
    open(next, { keepView = false } = {}) { const all = next.lines && seenAt() === allSeenAt; level = next; picked = null; show(); if (!keepView || all) fit(); },
    show, fit, bringIn,
    /* What a person may do to it: change what is drawn, and move the boxes. Picking, looking inside and zooming always go on. Shown at
       the next open(). `move` may be asked of each box, and `join` says at which ends of a box a new wire can begin, { in, out }: both,
       when it is not given. */
    allow({ change, move, join }) {
      mayChange = change && !byFinger;
      moves = byFinger ? () => false : typeof move === "function" ? move : () => move;
      joins = join ?? (() => ({ in: true, out: true }));
    },
    /* Give every box that has none a place, on this level and all inside it. One that has a place stays there. */
    place(top) {
      const was = level;
      (function each(l) {
        const fresh = l.boxes.filter((b) => b.x === undefined || b.y === undefined), had = l.boxes.filter((b) => !fresh.includes(b));
        if (fresh.length) {
          /* Laid out among themselves, along their own wires, and set down to the right of the others, from their top. */
          for (const b of fresh) b.x = b.y = 0;
          level = { boxes: fresh, wires: l.wires.filter((w) => [w.from, w.to].every((id) => fresh.some((b) => b.id === id))) };
          show(); tidy();
          if (had.length) {
            const all = [...nodes.values()], least = (i) => Math.min(...all.map((n) => n.pos[i]));
            const dx = Math.max(...had.map((b) => b.x)) + WIDTH + 70 - least(0), dy = Math.min(...had.map((b) => b.y)) - least(1);
            for (const n of all) n.pos = [n.pos[0] + dx, n.pos[1] + dy];
          }
          readPlaces();
        }
        for (const b of l.boxes) if (b.inside) each(b.inside);
      })(top);
      level = was;
    },
    /* Give the boxes of a level with `lines` their places in them. */
    lineUp(next) { const was = level; level = next; for (const b of level.boxes) { b.x ??= 0; b.y ??= 0; } show(); inLines(); readPlaces(); level = was; },
    /* Only words changed, on these boxes: cheap enough for every letter typed. */
    redress(ids) { for (const id of ids) dress(nodes.get(id)); view.setDirty(true, true); },
    pick(next) { picked = next; mark(); },
    focus() { canvas.focus(); },
    /* The page has no more use for it. */
    close() { sized.disconnect(); view.stopRendering(); if (!byFinger) view.unbindEvents(); },
    get picked() { return picked; },
    get zoom() { return view.ds.scale; },
    get offset() { return [...view.ds.offset]; },
    get namesDrawn() { return [...nodes.values()].every((n) => n.namesDrawn); },
    arrange() { tidy(); graph.onAfterChange(); fit(); },
    /* A clear place for a new box, as near as can be to the middle of what is seen. */
    freePlace() {
      const [x0, y0] = view.ds.convertCanvasToOffset([canvas.clientWidth / 2, canvas.clientHeight / 2]).map((v, i) => v - [WIDTH / 2, 40][i]);
      const taken = (x, y) => [...nodes.values()].some((n) => x < n.pos[0] + n.size[0] + 30 && x + WIDTH + 30 > n.pos[0] && y - TITLE < n.pos[1] + n.size[1] + 20 && y + 90 > n.pos[1] - TITLE);
      for (let ring = 0; ring < 40; ring++)
        for (let i = -ring; i <= ring; i++) for (const [a, b] of [[ring, i], [i, ring], [-ring, i], [i, -ring]])
          if (!taken(x0 + a * 90, y0 + b * 50)) return [x0 + a * 90, y0 + b * 50];
      return [x0, y0];
    },
    /* Where something is on the page, for the checks: a box's title, one of its two empty points, or a wire's middle. */
    where(id, side) {
      const r = canvas.getBoundingClientRect(), node = nodes.get(id);
      let p;
      if (!node) {
        const l = linkOf(id);
        p = view.computeConnectionPoint(nodes.get(l.wire.from).getConnectionPos(false, l.origin_slot), nodes.get(l.wire.to).getConnectionPos(true, l.target_slot), 0.35, ...ways());
      } else if (side) p = node.getConnectionPos(side === "in", (side === "in" ? node.inputs : node.outputs).findIndex((s) => !s.wire));
      else p = [node.pos[0] + 90, node.pos[1] - 14];
      const c = view.ds.convertOffsetToCanvas(p);
      return [c[0] + r.left, c[1] + r.top];
    },
  };
}
