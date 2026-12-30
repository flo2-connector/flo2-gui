/* A shape in three dimensions, to look at and turn. It and page/hands.js, where a person takes hold of one, are the only
   files that touch the library that shows it, and know nothing of designs. The page fetches it, and the library with it, when a person opens the first shape and not before. */
import { AmbientLight, Box3, BufferAttribute, BufferGeometry, DirectionalLight, DoubleSide, EdgesGeometry, GLTFLoader, Group, LineBasicMaterial, LineSegments, Mesh, MeshLambertMaterial, OrbitControls, PerspectiveCamera, Scene, STLLoader, ThreeMFLoader, unzipSync, Vector3, WebGLRenderer } from "./vendor/three-0.188.0.js";

/* Edges are drawn on shapes up to this many triangles: finding them in a larger one keeps the person waiting. */
const EDGES_UP_TO = 150000, GREY = 0xb9c4bf;
const sorry = (words) => Object.assign(new Error(words), { forThePerson: true });
const PACKED = "It is packed in a way this page can't open. Ask for it to be saved again without compression.";

/* ---- reading a file: { object, up, unit, pieceOf(mesh) -> [what makes it one piece, its name] } ---- */
/* A binary glTF. Only the shape and its plain colours are taken: a picture on a surface would have to be fetched from the file itself, which
   flo2.io's page policy refuses, and says nothing about the shape. */
async function glb(buffer) {
  const view = new DataView(buffer), length = view.byteLength > 20 && view.getUint32(12, true);
  if (!length || view.getUint32(0, true) !== 0x46546c67) throw new Error("not a glb");
  const json = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 20, length)));
  if (json.extensionsRequired?.some((x) => /draco|meshopt/i.test(x))) throw sorry(PACKED);
  if (json.buffers?.some((b) => b.uri)) throw sorry("Its shape is in a second file beside this one. Ask for it to be saved as one file.");
  (function plain(o) { for (const k of Object.keys(o)) if (/texture$/i.test(k)) delete o[k]; else if (o[k] && typeof o[k] === "object") plain(o[k]); })(json.materials ?? []);
  for (const k of ["images", "textures", "samplers", "animations"]) delete json[k];
  for (const k of ["extensionsUsed", "extensionsRequired"]) if (json[k]) json[k] = json[k].filter((x) => !/texture/i.test(x));
  const text = new TextEncoder().encode(JSON.stringify(json)), room = Math.ceil(text.length / 4) * 4, rest = new Uint8Array(buffer, 20 + length);
  const out = new Uint8Array(20 + room + rest.length).fill(0x20, 20, 20 + room), head = new DataView(out.buffer);
  [0x46546c67, 2, out.length, room, 0x4e4f534a].forEach((n, i) => head.setUint32(i * 4, n, true));
  out.set(text, 20); out.set(rest, 20 + room);
  const { scene, parser } = await new GLTFLoader().parseAsync(out.buffer, "");
  const node = (o) => { for (; o; o = o.parent) { const n = parser.associations.get(o)?.nodes; if (n !== undefined) return n; } };
  return { object: scene, up: "y", unit: 1000, pieceOf: (m) => [node(m), json.nodes[node(m)]?.name] };
}
const UNITS = { micron: 0.001, millimeter: 1, centimeter: 10, inch: 25.4, foot: 304.8, meter: 1000 };
function threeMf(buffer) {
  const model = Object.values(unzipSync(new Uint8Array(buffer), { filter: (f) => /3dmodel\.model$/i.test(f.name) }))[0];
  const unit = /<(?:\w+:)?model\b[^>]*?\bunit="(\w+)"/.exec(new TextDecoder().decode(model?.subarray(0, 4000)))?.[1] ?? "millimeter";
  return { object: new ThreeMFLoader().parse(buffer), up: "z", unit: UNITS[unit] ?? 1, pieceOf: (m) => [m.parent, m.parent.name || m.name] };
}
function stl(buffer) {
  const geometry = new STLLoader().parse(buffer);
  geometry.deleteAttribute("normal"); // which way each triangle faces is in the file too, and many programs leave it empty: its corners say it
  return { object: new Mesh(geometry), up: "z", unit: null, pieceOf: (m) => [m, ""] };
}
const READ = { glb, stl, "3mf": threeMf };
/* What page/shape-engine.js made of a shape's named steps. */
function made({ bodies }) {
  const object = new Group(), names = new Map();
  for (const { name, at, faces } of bodies) {
    const geometry = new BufferGeometry(); geometry.setAttribute("position", new BufferAttribute(at, 3)); geometry.setIndex(new BufferAttribute(faces, 1));
    const mesh = new Mesh(geometry); names.set(mesh, name); object.add(mesh);
  }
  return { object, up: "z", unit: 1, coloured: false, pieceOf: (m) => [m, names.get(m)] };
}

/* Where one stands to look, for each way up. */
const FROM = { z: { front: [0, -1, 0], side: [1, 0, 0], top: [0, 0, 1], corner: [0.55, -1, 0.6] }, y: { front: [0, 0, 1], side: [1, 0, 0], top: [0, 1, 0], corner: [0.55, 0.6, 1] } };

/* Show the file's bytes in `box`. Gives back what the page can do with it:
     pieces: [{ name, show(yes) }]   the things it is made of, each by the name the file gives it, or ""
     size: [across, deep, high], unit: how many millimetres one of its units is, or null when the file does not say
     look("front" | "side" | "top" | "corner" | "here"), all of it, "here" being from where one stands, facing() -> [round, up] in degrees, close()
   Throws with `forThePerson` on the error when its message can be read out to them. */
export async function showShape(box, buffer, name, label) {
  let read;
  try { read = await READ[/\w+$/.exec(name.toLowerCase())[0]](buffer); }
  catch (e) { console.warn(e); throw e.forThePerson ? e : sorry("This file could not be read as a shape. It may be damaged, or not what its name says."); }
  return show(box, read, label);
}
/* The same of a shape the engine made, with `change(bodies)` too: it takes the place of what is shown, seen from where the person stands. */
export const showMade = (box, bodies, label) => show(box, made(bodies), label);

function show(box, first, label) {
  const { up, unit } = first, z = up === "z", scene = new Scene(), camera = new PerspectiveCamera(32, 1, 1, 10), edges = new LineBasicMaterial({ color: 0x1a1c1b, transparent: true, opacity: 0.55 });
  let object, whole, size, round, pieces, triangles;
  /* Measured before anything that is shown is touched, so what can't be shown leaves the one before in its place. */
  function put({ object: next, pieceOf }) {
    const meshes = [], room = new Box3(); next.updateMatrixWorld(true); next.traverse((o) => { if (o.isMesh && o.geometry.attributes.position?.count) meshes.push(o); });
    for (const m of meshes) room.expandByObject(m, true);
    const across = room.getSize(new Vector3()), far = across.length() / 2;
    if (!(far > 0 && far < Infinity)) throw sorry("There is no shape in this file.");
    const count = meshes.reduce((n, m) => n + (m.geometry.index ?? m.geometry.attributes.position).count / 3, 0), named = new Map(), hidden = pieces?.map((p) => p.of.every((m) => !m.visible));
    for (const m of meshes) {
      const { geometry } = m, was = [m.material].flat()[0];
      const flat = !geometry.attributes.normal; // a file that says nothing of how light falls on it means its triangles as they are
      // One plain material for every kind of file: what a file says of shine needs surroundings to be mirrored in, and is black without.
      m.material = new MeshLambertMaterial({ flatShading: flat, color: unit !== null && first.coloured !== false && was?.color ? was.color : GREY, side: DoubleSide, vertexColors: !!geometry.attributes.color, transparent: was?.opacity < 1, opacity: was?.opacity ?? 1, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
      if (count <= EDGES_UP_TO) m.add(new LineSegments(new EdgesGeometry(geometry, 30), edges));
      const [one, its] = pieceOf(m);
      if (!named.has(one)) named.set(one, { name: its ?? "", of: [] });
      named.get(one).of.push(m);
    }
    if (object) { scene.remove(object); clear(object); }
    scene.add(next); object = next; whole = room; size = across; round = far; pieces = [...named.values()]; triangles = count;
    if (hidden?.length === pieces.length) pieces.forEach((p, i) => { if (hidden[i]) for (const m of p.of) m.visible = false; });
  }
  const clear = (it) => it.traverse((o) => { o.geometry?.dispose(); if (o.material !== edges) [o.material].flat().forEach((m) => m?.dispose()); });
  put(first);
  camera.up.set(0, z ? 0 : 1, z ? 1 : 0);
  scene.add(camera, new AmbientLight(0xffffff, 1.1));
  const lamp = new DirectionalLight(0xffffff, 2.2); lamp.position.set(-0.5, 0.9, 1); camera.add(lamp, lamp.target); // both go with whoever looks: no side is dark, and the light is the same whatever the file's units and wherever its shape stands

  const canvas = Object.assign(document.createElement("canvas"), { tabIndex: 0, ariaLabel: label });
  let screen;
  try { screen = new WebGLRenderer({ canvas, antialias: true, alpha: true }); }
  catch { throw sorry("This browser can't show shapes here: its 3D drawing (WebGL) is turned off or missing."); }
  box.replaceChildren(canvas);
  const by = new OrbitControls(camera, canvas); by.enableDamping = false;
  const reach = () => { by.minDistance = round / 50; by.maxDistance = round * 12; }; reach();

  /* Drawn when something has changed, and otherwise not at all, so an open shape costs a laptop nothing. */
  let waits = 0; const ahead = []; // what is done ahead of each picture
  const draw = () => { waits ||= requestAnimationFrame(() => { waits = 0; const d = camera.position.distanceTo(by.target); camera.near = Math.max(d - round * 3, d / 200); camera.far = d + round * 3; camera.updateProjectionMatrix(); for (const does of ahead) does(); screen.render(scene, camera); }); };
  function look(from) {
    const middle = whole.getCenter(new Vector3()), half = Math.min(1, camera.aspect) * Math.tan((camera.fov / 2) * Math.PI / 180);
    const was = by.target.clone(); by.target.copy(middle); camera.position.copy(from === "here" ? camera.position.clone().sub(was) : new Vector3(...FROM[up][from])).normalize().multiplyScalar((round * 1.08) / Math.sin(Math.atan(half))).add(middle);
    by.update(); draw();
  }
  const fit = () => { const { clientWidth: w, clientHeight: h } = box; if (!w || !h) return; screen.setPixelRatio(Math.min(devicePixelRatio, 2)); screen.setSize(w, h, false); camera.aspect = w / h; draw(); };
  by.addEventListener("change", draw);
  canvas.addEventListener("webglcontextrestored", draw);
  canvas.addEventListener("keydown", (e) => {
    const step = Math.PI / 12, does = { ArrowLeft: () => by.rotateLeft(step), ArrowRight: () => by.rotateLeft(-step), ArrowUp: () => by.rotateUp(step), ArrowDown: () => by.rotateUp(-step), "+": () => by.dollyIn(1.2), "=": () => by.dollyIn(1.2), "-": () => by.dollyOut(1.2) }[e.key];
    if (!does || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault(); does(); by.update(); draw();
  });
  const room = new ResizeObserver(fit); room.observe(box);
  fit(); look("corner");

  const asPieces = () => { const seen = new Map(); return pieces.map(({ name: n }, i) => { const nth = (seen.get(n) ?? 0) + 1; seen.set(n, nth); return { name: n && nth > 1 ? `${n} (${nth})` : n, show(yes) { for (const m of pieces[i]?.of ?? []) m.visible = yes; draw(); } }; }); };
  return {
    get pieces() { return asPieces(); }, get size() { return z ? [size.x, size.y, size.z] : [size.x, size.z, size.y]; }, get triangles() { return triangles; }, unit, look,
    change(bodies) { put(made(bodies)); reach(); draw(); },
    facing: () => [by.getAzimuthalAngle(), Math.PI / 2 - by.getPolarAngle()].map((a) => Math.round((a * 180) / Math.PI)), away: () => by.getDistance(),
    inside: { scene, camera, canvas, by, draw, ahead, bodies: () => object.children, get round() { return round; } }, // for page/hands.js
    close() { cancelAnimationFrame(waits); room.disconnect(); by.dispose(); clear(object); edges.dispose(); screen.dispose(); canvas.remove(); },
  };
}
