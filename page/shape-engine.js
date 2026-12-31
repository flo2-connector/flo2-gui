/* Works out a shape from its named steps, apart from the page, as a worker of its own: the only file that touches the library that joins and
   cuts. flo2.io serves this one file with rules of its own that let that library run (WebAssembly); the page's rules stay as they are, and
   nothing here can reach the page or the person's session. It is asked { ask, text, values }, a file and its numbers, or { ask, steps }, steps
   already read, and answers { ask, bodies, volume } or { ask, sorry }: each body { name, at, faces }, corners in millimetres and triangles by corner.
   Of steps it tells more, for whoever is drawing them: each body its `volume`, in how many `loose` pieces it is and which step each triangle is
   `of`; and `idle`, the steps that change nothing. */
import Module from "./vendor/manifold-4.0.0.js";
import { around, readSteps } from "./steps.js";

/* A round thing is drawn with this many sides; its volume is then within 1 part in 2,000. */
const ROUND = 128;
const engine = Module({ locateFile: () => new URL("./vendor/manifold-4.0.0.wasm", import.meta.url).href }).then((it) => { it.setup(); return it; });

const long = (v) => Math.hypot(...v), over = (v, n) => v.map((x) => x / n), cross = ([a, b, c], [d, e, f]) => [b * f - c * e, c * d - a * f, a * e - b * d];
/* Between two outlines: a wall of flat pieces from the one to the other, and a lid on each. */
function loftOf({ Manifold, Mesh, triangulate }, [a, b]) {
  const n = a.at.length, faces = [], lid = ({ flat }, from, back) => {
    const turned = around(flat) < 0, ring = turned ? [...flat].reverse() : flat, nth = (i) => from + (turned ? n - 1 - i : i);
    for (const [p, q, r] of triangulate([ring])) faces.push(...(turned !== back ? [nth(p), nth(r), nth(q)] : [nth(p), nth(q), nth(r)]));
  };
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; faces.push(i, j, n + j, i, n + j, n + i); }
  lid(a, 0, true); lid(b, n, false);
  const at = [...a.at, ...b.at];
  let six = 0; for (let i = 0; i < faces.length; i += 3) { const [p, q, r] = [0, 1, 2].map((k) => at[faces[i + k]]), [x, y, z] = cross(q, r); six += p[0] * x + p[1] * y + p[2] * z; }
  if (six < 0) for (let i = 0; i < faces.length; i += 3) [faces[i], faces[i + 1]] = [faces[i + 1], faces[i]];
  return new Manifold(new Mesh({ numProp: 3, vertProperties: new Float32Array(at.flat()), triVerts: new Uint32Array(faces) }));
}
function solidOf(library, { type, sizes, places, rings }, keep) {
  if (type === "loft") return loftOf(library, rings);
  const { Manifold } = library;
  if (type === "box") return keep(Manifold.cube([sizes.length, sizes.width, sizes.height])).translate(places.corner);
  const up = over(places.axis, long(places.axis)), side = cross(up, Math.abs(up[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0]), x = over(side, long(side)), y = cross(up, x);
  return keep(Manifold.cylinder(sizes.height, sizes.radius, sizes.radius, ROUND)).transform([...x, 0, ...y, 0, ...up, 0, ...places.base, 1]);
}
function madeOf(library, steps, telling) {
  const bodies = [], done = [], idle = [], which = new Map(), keep = (it) => { done.push(it); return it; };
  try {
    steps.forEach((step, i) => {
      let it = keep(solidOf(library, step, keep)); const last = bodies.at(-1);
      /* The library remembers which solid each triangle came from, by a number that all its plain solids share until each is given its own. */
      if (telling) { it = keep(it.asOriginal()); which.set(it.originalID(), i); }
      if (step.does === "new_body") bodies.push({ name: step.body, it });
      else {
        const was = last.it; last.it = keep(step.does === "join" ? was.add(it) : step.does === "cut" ? was.subtract(it) : was.intersect(it));
        if (telling && Math.abs(last.it.volume() - was.volume()) <= was.volume() * 1e-9) idle.push(i);
      }
    });
    let volume = 0;
    const out = bodies.map(({ name, it }) => {
      if (it.status() !== "NoError") throw new Error(`the library says ${it.status()}`);
      volume += it.volume();
      const { numProp, vertProperties, triVerts, runIndex, runOriginalID } = it.getMesh(), at = new Float32Array((vertProperties.length / numProp) * 3);
      for (let i = 0; i < at.length / 3; i++) for (let k = 0; k < 3; k++) at[i * 3 + k] = vertProperties[i * numProp + k];
      const body = { name, at, faces: new Uint32Array(triVerts) };
      if (!telling) return body;
      const of = new Uint16Array(triVerts.length / 3); runOriginalID.forEach((id, r) => of.fill(which.get(id), runIndex[r] / 3, runIndex[r + 1] / 3));
      return { ...body, of, volume: it.volume(), loose: it.decompose().map(keep).length };
    });
    return { bodies: out, volume, ...(telling ? { idle } : {}) };
  } finally { for (const it of done) it.delete(); } // the library keeps its own memory, which nothing clears by itself
}

addEventListener("message", async ({ data: { ask, text, values, steps } }) => {
  try {
    const made = madeOf(await engine, steps ?? readSteps(text).stepsWith(values), !!steps);
    if (!steps && !(made.volume > 0)) throw Object.assign(new Error("With these numbers nothing is left of the shape."), { forThePerson: true });
    postMessage({ ask, ...made }, made.bodies.flatMap((b) => [b.at.buffer, b.faces.buffer]));
  } catch (e) {
    if (!e.forThePerson) console.warn(e);
    postMessage({ ask, sorry: e.forThePerson ? e.message : "The shape could not be worked out from these numbers." });
  }
});
