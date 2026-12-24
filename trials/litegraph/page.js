"use strict";
/* The page: everything that is about designs. The drawing part (drawing.js) is told these names and rules. */
const KINDS = {
  part: { label: "Part", color: "#2f5d52" },
  person: { label: "Person", color: "#6a4b7c" },
  outside: { label: "Outside system", color: "#5a5548" },
};
const CARRIES = {
  signal: { label: "Signal", color: "#6db3f2" },
  power: { label: "Power", color: "#f0a43c" },
  water: { label: "Water", color: "#7fd08a" },
};
const port = (id, name, side, carries) => ({ id, name, side, carries });
const box = (id, name, x, y, text, ports, inside, kind) => ({ id, kind: kind || "part", name, text, x, y, ports, inside: inside || { boxes: [], wires: [] } });
const wire = (id, a, ap, b, bp, carries, text) => ({ id, carries, text: text || "", from: { box: a, port: ap }, to: { box: b, port: bp } });

let design = {
  name: "Coffee machine",
  top: {
    boxes: [
      box("user", "Person", 0, 40, "Chooses a cup and presses start.", [port("u1", "choice", "out", "signal")], null, "person"),
      box("supply", "Power supply", 0, 260, "Turns wall power into what the parts need.", [port("s1", "power", "out", "power")]),
      box("control", "Controls", 330, 0, "Runs a brew from start to finish and stops when anything is wrong.",
        [port("c1", "choice", "in", "signal"), port("c2", "power", "in", "power"), port("c3", "temperature", "in", "signal"), port("c4", "heat", "out", "signal"), port("c5", "run pump", "out", "signal")]),
      box("tank", "Water tank", 330, 330, "Holds a day's water and can be filled by hand.", [port("t1", "water", "out", "water")]),
      box("heater", "Heater", 680, 40, "Brings water to brewing temperature and keeps it there.",
        [port("h1", "heat", "in", "signal"), port("h2", "power", "in", "power"), port("h3", "water", "in", "water"), port("h4", "hot water", "out", "water"), port("h5", "temperature", "out", "signal")],
        { boxes: [
            box("element", "Heating element", 330, 0, "Heats the water.", [port("e1", "on", "in", "signal"), port("e2", "warmth", "out", "signal")]),
            box("thermostat", "Thermostat", 0, 0, "Never lets the water pass 96 °C.", [port("m1", "warmth", "in", "signal"), port("m2", "on", "out", "signal")]),
          ], wires: [wire("w9", "thermostat", "m2", "element", "e1", "signal")] }),
      box("pump", "Pump", 680, 350, "Pushes water through the coffee.", [port("p1", "run", "in", "signal"), port("p2", "water", "in", "water"), port("p3", "water", "out", "water")]),
    ],
    wires: [
      wire("w1", "user", "u1", "control", "c1", "signal", "Which cup, and start."),
      wire("w2", "supply", "s1", "control", "c2", "power"),
      wire("w3", "control", "c4", "heater", "h1", "signal"),
      wire("w4", "supply", "s1", "heater", "h2", "power"),
      wire("w5", "control", "c5", "pump", "p1", "signal"),
      wire("w6", "tank", "t1", "pump", "p2", "water"),
    ],
  },
};

const $ = (id) => document.getElementById(id);
const el = (tag, props, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
const flags = new URLSearchParams(location.search);
const viewOnly = flags.has("view") || matchMedia("(pointer: coarse) and (hover: none)").matches;

let path = [];
let saved = JSON.stringify(design);
const past = [];
const level = () => path.reduce((l, id) => l.boxes.find((b) => b.id === id).inside, design.top);
let quiet;
function say(text) { $("message").textContent = text; clearTimeout(quiet); quiet = setTimeout(() => ($("message").textContent = ""), 6000); }

function changed() {
  const now = JSON.stringify(design);
  if (now === saved) return;
  past.push(saved); saved = now;
  $("undo").disabled = false;
}
function undo() {
  if (!past.length) return;
  saved = past.pop(); design = JSON.parse(saved);
  $("undo").disabled = !past.length;
  try { level(); } catch { path = []; }
  go();
}

const drawing = createDrawing($("canvas"), {
  kinds: KINDS, carries: CARRIES, viewOnly, libraryTouch: flags.has("library-touch"), pointerMode: flags.has("pointer"),
  onChange: changed,
  onSelect: panel,
  onOpen: (b) => { path.push(b.id); go(); },
  onRefused: say,
  whyNot: (a, b) => (b ? `That wire was refused: ${CARRIES[a].label.toLowerCase()} cannot go into a point for ${CARRIES[b].label.toLowerCase()}.`
    : `That wire was refused: this box has no point for ${CARRIES[a].label.toLowerCase()}.`),
});

function go() {
  $("message").textContent = "";
  drawing.open(level());
  const names = [design.name];
  path.reduce((l, id) => { const b = l.boxes.find((b) => b.id === id); names.push(b.name); return b.inside; }, design.top);
  $("trail").replaceChildren(...names.flatMap((name, i) => i === names.length - 1
    ? [el("span", { ariaCurrent: "page", textContent: name })]
    : [el("button", { type: "button", textContent: name, onclick: () => { path = path.slice(0, i); go(); } }), "›"]));
}

function field(label, tag, value, set) {
  const input = el(tag, { value, readOnly: viewOnly });
  input.oninput = () => { set(input.value); drawing.refresh(); };
  input.onchange = changed;
  return el("label", {}, label, input);
}

function panel(what) {
  const p = $("panel");
  if (!what) {
    p.replaceChildren(el("h2", { textContent: "Details" }), el("p", { className: "quiet", textContent: viewOnly
      ? "Tap a box or a wire to read it. Tap a box twice to look inside." : "Choose a box or a wire. Drag from one point to another to join two boxes. Double-click a box to look inside." }));
    return;
  }
  const l = level();
  const remove = el("button", { type: "button", textContent: "Delete", onclick: () => drawing.removeSelected() });
  if (what.wire) {
    const w = l.wires.find((w) => w.id === what.wire);
    const end = (e) => { const b = l.boxes.find((b) => b.id === e.box); return `${b.name}: ${b.ports.find((x) => x.id === e.port).name}`; };
    p.replaceChildren(el("h2", { textContent: "Connection" }), el("p", { textContent: `${end(w.from)} → ${end(w.to)}` }),
      el("p", { className: "quiet", textContent: `Flow: ${CARRIES[w.carries].label.toLowerCase()}` }),
      field("What should this connection do?", "textarea", w.text, (v) => (w.text = v)), ...(viewOnly ? [] : [el("div", { className: "actions" }, remove)]));
    return;
  }
  const b = l.boxes.find((b) => b.id === what.box);
  const ports = b.ports.map((x) => el("div", { className: "port" },
    el("span", {}, x.name + " ", el("small", { textContent: `${x.side}, ${CARRIES[x.carries].label.toLowerCase()}` })),
    ...(viewOnly ? [] : [el("button", { type: "button", textContent: "Remove", onclick: () => { b.ports = b.ports.filter((y) => y !== x); drawing.refresh(); changed(); panel(what); } })])));
  const name = el("input", { ariaLabel: "New port's name", placeholder: "Name", id: "port-name" });
  const side = el("select", { ariaLabel: "In or out", id: "port-side" }, new Option("In", "in"), new Option("Out", "out"));
  const carries = el("select", { ariaLabel: "What it carries", id: "port-carries" }, ...Object.entries(CARRIES).map(([k, c]) => new Option(c.label, k)));
  const add = el("button", { type: "button", textContent: "Add port", id: "port-add", onclick: () => {
    if (!name.value.trim()) { name.focus(); return; }
    b.ports.push({ id: "port-" + Math.random().toString(36).slice(2, 9), name: name.value.trim(), side: side.value, carries: carries.value });
    drawing.refresh(); changed(); panel(what);
  } });
  p.replaceChildren(el("h2", { textContent: KINDS[b.kind].label }),
    field("Name", "input", b.name, (v) => (b.name = v)),
    field("What should it do?", "textarea", b.text, (v) => (b.text = v)),
    el("div", { className: "actions" }, el("button", { type: "button", textContent: "Look inside", onclick: () => { path.push(b.id); go(); } }), ...(viewOnly ? [] : [remove])),
    el("h2", { textContent: "Ports" }), ...ports, ...(viewOnly ? [] : [name, el("div", { className: "row" }, side, carries), el("div", { className: "actions" }, add)]));
}

if (viewOnly) $("palette").hidden = $("undo").hidden = $("arrange").hidden = true;
for (const [id, kind] of Object.entries(KINDS))
  $("palette").append(el("button", { type: "button", textContent: kind.label, onclick: () => drawing.add(id, "New " + kind.label.toLowerCase()) }));
$("undo").onclick = undo;
$("arrange").onclick = () => drawing.arrange();
$("fit").onclick = () => drawing.fit();
document.addEventListener("keydown", (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key === "z" && !/INPUT|TEXTAREA/.test(e.target.tagName)) { e.preventDefault(); undo(); }
});
go();
window.trial = { get design() { return design; }, get path() { return path; }, drawing };
