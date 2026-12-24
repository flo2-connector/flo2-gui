"use strict";
/* The drawing part. It knows only boxes, boxes inside boxes, wires and order, and is the only file that touches
   litegraph.js. Names, colours and rules are handed to it.

   A level is { boxes: [{ id, kind, name, text, x, y, ports, inside }], wires: [{ id, from, to, carries, text }] }
   A port is { id, name, side: "in" | "out", carries }; a wire's end is { box, port }.

   createDrawing(canvas, { kinds, carries, mayJoin, viewOnly, onChange, onSelect, onOpen, onRefused }) */
(function () {
  const TITLE = 30, SLOT = 20, WIDTH = 230, LINE = 17;
  const newId = (p) => p + "-" + Math.random().toString(36).slice(2, 9);

  function Box() { this.serialize_widgets = false; this.resizable = false; }
  Box.title = "Box";
  Box.prototype.onDrawForeground = function (ctx, view) {
    if (this.flags.collapsed || !this.lines) return;
    if (view.ds.scale < 0.5) { // zoomed out, the library leaves the names off
      ctx.font = "600 17px system-ui, sans-serif"; ctx.fillStyle = "#ecebe6"; ctx.textAlign = "left";
      ctx.fillText(this.title, 32, -9, this.size[0] - 40);
      this.namesDrawn = true;
    }
    ctx.font = "13px system-ui, sans-serif";
    ctx.fillStyle = "#c9cbc5";
    ctx.textAlign = "left";
    this.lines.forEach((t, i) => ctx.fillText(t, 12, this.textTop + LINE * (i + 1)));
  };
  /* A point that already has a wire gets a second row of the same port: the library keeps one wire for each input. */
  Box.prototype.onBeforeConnectInput = function (slot) {
    const wanted = this.inputs[slot];
    if (wanted.link == null) return slot;
    const free = this.inputs.findIndex((i) => i.port === wanted.port && i.link == null);
    if (free >= 0) return free;
    this.addInput(wanted.name, wanted.type, { port: wanted.port, color_on: wanted.color_on, color_off: wanted.color_off });
    return this.inputs.length - 1;
  };
  Box.prototype.onConnectInput = function (slot, type, output, from) {
    return !this.mayJoin || this.mayJoin(from, output, this, this.inputs[slot]);
  };
  LiteGraph.registerNodeType("flo2/box", Box);

  function wrap(ctx, text, width, most) {
    const lines = [];
    let line = "";
    for (const word of (text || "").split(/\s+/).filter(Boolean)) {
      const next = line ? line + " " + word : word;
      if (line && ctx.measureText(next).width > width) { lines.push(line); line = word; } else line = next;
    }
    if (line) lines.push(line);
    if (lines.length > most) { lines.length = most; lines[most - 1] += " …"; }
    return lines;
  }

  window.createDrawing = function (canvas, given) {
    LiteGraph.pointerevents_method = given.pointerMode || given.libraryTouch ? "pointer" : "mouse";
    LiteGraph.NODE_TITLE_COLOR = "#ecebe6";
    LiteGraph.NODE_DEFAULT_BGCOLOR = "#2e3331";
    LiteGraph.NODE_TEXT_COLOR = "#c9cbc5";
    const graph = new LGraph();
    const view = new LGraphCanvas(canvas, graph, { skip_events: true, skip_render: true });
    let level = { boxes: [], wires: [] }, loading = false, pending = false, selected = null, refusal = null;

    Object.assign(view, {
      background_image: null, clear_background_color: "#1a1c1b", show_info: false, render_canvas_border: false,
      allow_searchbox: false, allow_reconnect_links: false, render_link_tooltip: false,
      title_text_font: "600 14px system-ui, sans-serif", inner_text_font: "13px system-ui, sans-serif",
      processContextMenu() {}, copyToClipboard() {}, pasteFromClipboard() {}, processDrop() {}, showLinkMenu() {},
      onShowNodePanel: (node) => setTimeout(() => given.onOpen(node.box), 0), // after the library is done with the click
      onDrawBackground: grid,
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
    new ResizeObserver(resize).observe(canvas);

    function grid(ctx, area) {
      if (view.ds.scale < 0.5) return;
      ctx.fillStyle = "#383d3a";
      for (let x = Math.floor(area[0] / 40) * 40; x < area[0] + area[2]; x += 40)
        for (let y = Math.floor(area[1] / 40) * 40; y < area[1] + area[3]; y += 40) ctx.fillRect(x, y, 1.5, 1.5);
    }

    for (const [id, c] of Object.entries(given.carries)) LGraphCanvas.link_type_colors[id] = c.color;

    function show() {
      loading = true;
      view.deselectAllNodes();
      const lastClick = view.last_mouseclick; // clear() forgets it, and with it half of a double-click
      graph.clear();
      graph.attachCanvas(view);
      view.last_mouseclick = lastClick;
      const byId = {};
      for (const box of level.boxes) {
        const node = LiteGraph.createNode("flo2/box");
        const kind = given.kinds[box.kind];
        node.box = box;
        node.title = (box.inside && box.inside.boxes.length ? "▣ " : "") + box.name;
        node.color = kind.color;
        node.pos = [box.x, box.y];
        node.mayJoin = join;
        for (const port of box.ports) {
          const color = given.carries[port.carries].color, extra = { port: port.id, color_on: color, color_off: color };
          if (port.side === "out") node.addOutput(port.name, port.carries, extra);
          else {
            const rows = Math.max(1, level.wires.filter((w) => w.to.box === box.id && w.to.port === port.id).length);
            for (let i = 0; i < rows; i++) node.addInput(port.name, port.carries, extra);
          }
        }
        view.ctx.font = "13px system-ui, sans-serif";
        node.lines = wrap(view.ctx, box.text, WIDTH - 24, 4);
        node.textTop = Math.max((node.inputs || []).length, (node.outputs || []).length) * SLOT + 8;
        node.size = [WIDTH, node.textTop + node.lines.length * LINE + 12];
        graph.add(node, true);
        byId[box.id] = node;
      }
      for (const wire of level.wires) {
        const a = byId[wire.from.box], b = byId[wire.to.box];
        const link = a.connect(a.outputs.findIndex((o) => o.port === wire.from.port), b,
          b.inputs.findIndex((i) => i.port === wire.to.port && i.link == null));
        if (link) link.wire = wire;
      }
      loading = false;
      if (selected) mark(selected);
      /* clear() empties the list that clicks are looked up in, and the area it is made from: a click before the next redraw would find no box. */
      view.ds.computeVisibleArea();
      view.computeVisibleNodes(null, view.visible_nodes);
      view.setDirty(true, true);
    }

    function join(from, output, to, input) {
      if (loading) return true;
      const a = { box: from.box, port: from.box.ports.find((p) => p.id === output.port) };
      const b = { box: to.box, port: to.box.ports.find((p) => p.id === input.port) };
      if (level.wires.some((w) => w.from.port === a.port.id && w.to.port === b.port.id)) { refusal = "These two are already joined."; return false; }
      const why = given.mayJoin && given.mayJoin(a, b);
      if (why) refusal = why;
      return !why;
    }

    /* The library changed something: read it back into the level, once, after the library has finished. */
    graph.onAfterChange = graph.onConnectionChange = function () {
      if (loading || pending) return;
      pending = true;
      setTimeout(() => {
        pending = false;
        level.boxes = graph._nodes.slice().sort((a, b) => level.boxes.indexOf(a.box) - level.boxes.indexOf(b.box))
          .map((n) => Object.assign(n.box, { x: Math.round(n.pos[0]), y: Math.round(n.pos[1]) }));
        let made = null;
        level.wires = Object.values(graph.links).filter(Boolean).map((l) => {
          if (!l.wire) {
            const a = graph.getNodeById(l.origin_id), b = graph.getNodeById(l.target_id);
            made = l.wire = { id: newId("wire"), carries: l.type, text: "",
              from: { box: a.box.id, port: a.outputs[l.origin_slot].port }, to: { box: b.box.id, port: b.inputs[l.target_slot].port } };
          }
          return l.wire;
        });
        if (made) select({ wire: made.id });
        else if (selected && !find(selected)) select(null);
        show();
        given.onChange();
      }, 0);
    };

    const find = (s) => (s.box ? level.boxes.find((b) => b.id === s.box) : level.wires.find((w) => w.id === s.wire));
    function mark(s) {
      view.highlighted_links = {};
      /* The library reports this as if a person had picked the box (twice: nothing, then the box). It is only our own mark, so the
         page must not hear of it: told on every redraw, it rebuilt the side panel under the person's typing. */
      const was = loading;
      loading = true;
      if (s && s.box) { const n = graph._nodes.find((n) => n.box.id === s.box); if (n) view.selectNode(n); }
      loading = was;
      if (s && s.wire) for (const l of Object.values(graph.links)) if (l.wire && l.wire.id === s.wire) view.highlighted_links[l.id] = true;
      view.setDirty(true, true);
    }
    function select(s) { selected = s; mark(s); given.onSelect(s); }

    view.onSelectionChange = (nodes) => {
      if (loading) return;
      const first = Object.values(nodes)[0];
      const next = first ? { box: first.box.id } : null;
      if (JSON.stringify(next) === JSON.stringify(selected) || (!next && selected && selected.wire)) return;
      selected = next;
      given.onSelect(next);
    };

    function toGraph(e) {
      const r = canvas.getBoundingClientRect();
      return view.ds.convertCanvasToOffset([e.clientX - r.left, e.clientY - r.top]);
    }
    function wireAt(p) {
      for (const l of Object.values(graph.links)) {
        const a = graph.getNodeById(l.origin_id).getConnectionPos(false, l.origin_slot);
        const b = graph.getNodeById(l.target_id).getConnectionPos(true, l.target_slot);
        for (let t = 0.04; t < 0.97; t += 0.02) {
          const c = view.computeConnectionPoint(a, b, t, LiteGraph.RIGHT, LiteGraph.LEFT);
          if (Math.hypot(c[0] - p[0], c[1] - p[1]) < 8 / view.ds.scale) return l.wire;
        }
      }
      return null;
    }
    /* Anywhere on a wire picks it; the library only answers on its middle dot. */
    view.onMouse = (e) => {
      if (e.which !== 1 || graph.getNodeOnPos(e.canvasX, e.canvasY, undefined, 12)) return false;
      const wire = wireAt([e.canvasX, e.canvasY]);
      if (wire) { view.deselectAllNodes(); select({ wire: wire.id }); return true; }
      if (selected && selected.wire) select(null);
      return false;
    };

    /* Say why a wire was refused; the library drops it without a word. */
    const up = view.processMouseUp;
    view.processMouseUp = function (e) {
      const from = view.connecting_output || view.connecting_input, backwards = !!view.connecting_input, start = view.connecting_node;
      const before = graph.last_link_id;
      refusal = null;
      const result = up.call(this, e);
      if (from && graph.last_link_id === before) {
        const p = toGraph(e), node = graph.getNodeOnPos(p[0], p[1], undefined, 5);
        if (node && node !== start) {
          const slot = backwards ? view.isOverNodeOutput(node, p[0], p[1]) : view.isOverNodeInput(node, p[0], p[1]);
          const to = slot >= 0 ? (backwards ? node.outputs : node.inputs)[slot] : null;
          given.onRefused(refusal || given.whyNot(from.type, to && to.type));
          setTimeout(show, 0);
        }
      }
      return result;
    };

    canvas.addEventListener("wheel", (e) => {
      e.preventDefault();
      const r = canvas.getBoundingClientRect();
      view.ds.changeScale(view.ds.scale * Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)), [e.clientX - r.left, e.clientY - r.top]);
      view.setDirty(true, true);
    }, { passive: false });

    if (given.viewOnly && !given.libraryTouch) touchView();
    else {
      view.processMouseWheel = () => {};
      if (given.viewOnly) view.read_only = true;
      view.options.skip_events = false;
      view.bindEvents();
      canvas.addEventListener("keydown", (e) => {
        if ((e.key === "Delete" || e.key === "Backspace") && selected && selected.wire) removeSelected();
      });
    }

    /* On a phone: one finger moves, two fingers zoom, a tap picks, a second tap opens. The library has none of the zoom. */
    function touchView() {
      const fingers = new Map();
      let moved = 0, spread = 0, lastTap = 0, lastBox = null;
      const at = (e) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
      canvas.addEventListener("pointerdown", (e) => { canvas.setPointerCapture(e.pointerId); fingers.set(e.pointerId, at(e)); if (fingers.size === 1) moved = 0; spread = 0; });
      canvas.addEventListener("pointermove", (e) => {
        const old = fingers.get(e.pointerId);
        if (!old) return;
        const now = at(e);
        fingers.set(e.pointerId, now);
        moved += Math.hypot(now[0] - old[0], now[1] - old[1]);
        view.ds.offset[0] += (now[0] - old[0]) / fingers.size / view.ds.scale;
        view.ds.offset[1] += (now[1] - old[1]) / fingers.size / view.ds.scale;
        if (fingers.size === 2) {
          const [a, b] = [...fingers.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
          if (spread) view.ds.changeScale(view.ds.scale * d / spread, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]);
          spread = d;
        }
        view.setDirty(true, true);
      });
      const end = (e) => {
        if (fingers.delete(e.pointerId) && !fingers.size && moved < 8 && e.type === "pointerup") {
          const p = toGraph(e), node = graph.getNodeOnPos(p[0], p[1]);
          const again = node && node.box === lastBox && Date.now() - lastTap < 400;
          lastTap = Date.now(); lastBox = node && node.box;
          view.deselectAllNodes();
          const wire = !node && wireAt(p);
          select(node ? { box: node.box.id } : wire ? { wire: wire.id } : null);
          if (again) given.onOpen(node.box);
        }
        spread = 0;
      };
      canvas.addEventListener("pointerup", end);
      canvas.addEventListener("pointercancel", end);
    }

    function removeSelected() {
      if (!selected) return;
      if (selected.box) { level.boxes = level.boxes.filter((b) => b.id !== selected.box); level.wires = level.wires.filter((w) => w.from.box !== selected.box && w.to.box !== selected.box); }
      else level.wires = level.wires.filter((w) => w.id !== selected.wire);
      select(null); show(); given.onChange();
    }

    view.startRendering();
    const api = {
      open(next) { level = next; selected = null; show(); api.fit(); given.onSelect(null); },
      refresh() { level.wires = level.wires.filter((w) => [w.from, w.to].every((end) => level.boxes.some((b) => b.id === end.box && b.ports.some((p) => p.id === end.port)))); show(); },
      add(kind, name) {
        const [x, y] = view.ds.convertCanvasToOffset([canvas.clientWidth / 2 - WIDTH / 2, canvas.clientHeight / 2 - 60]);
        const box = { id: newId("box"), kind, name, text: "", x: Math.round(x), y: Math.round(y), ports: [], inside: { boxes: [], wires: [] } };
        level.boxes.push(box); show(); select({ box: box.id }); given.onChange();
      },
      arrange() { loading = true; graph.arrange(70); loading = false; graph.onAfterChange(); setTimeout(api.fit, 10); },
      fit() {
        resize();
        if (!graph._nodes.length) { view.ds.reset(); return; }
        const n = graph._nodes, pad = 40;
        const x0 = Math.min(...n.map((a) => a.pos[0])) - pad, y0 = Math.min(...n.map((a) => a.pos[1])) - TITLE - pad;
        const x1 = Math.max(...n.map((a) => a.pos[0] + a.size[0])) + pad, y1 = Math.max(...n.map((a) => a.pos[1] + a.size[1])) + pad;
        const s = Math.min(canvas.clientWidth / (x1 - x0), canvas.clientHeight / (y1 - y0), 1.2);
        view.ds.scale = Math.max(s, view.ds.min_scale);
        view.ds.offset[0] = canvas.clientWidth / s / 2 - (x0 + x1) / 2;
        view.ds.offset[1] = canvas.clientHeight / s / 2 - (y0 + y1) / 2;
        view.setDirty(true, true);
      },
      select, removeSelected,
      get zoom() { return view.ds.scale; }, get offset() { return [...view.ds.offset]; },
      get namesDrawn() { return graph._nodes.every((n) => n.namesDrawn); },
      /* Where something is on the page, for the checks. */
      where(boxId, portId) {
        const node = graph._nodes.find((n) => n.box.id === boxId), r = canvas.getBoundingClientRect();
        const slots = portId && [["in", node.inputs], ["out", node.outputs]].flatMap(([s, l]) => (l || []).map((x, i) => ({ s, i, port: x.port }))).find((x) => x.port === portId);
        const p = slots ? node.getConnectionPos(slots.s === "in", slots.i) : [node.pos[0] + 90, node.pos[1] - 14];
        const c = view.ds.convertOffsetToCanvas(p);
        return [c[0] + r.left, c[1] + r.top];
      },
    };
    return api;
  };
})();
