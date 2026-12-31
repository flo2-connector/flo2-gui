/* Taking hold of a shape with the mouse, on top of what page/shape.js shows: a piece is pressed to pick it, dragged over the floor, lifted by
   its arrow, and made larger or smaller by the handles on its sides. It knows boxes and round things with a place and a size, and nothing
   of designs. Like the drawing, it tells only what a person did. */
import { BoxGeometry, BufferAttribute, BufferGeometry, ConeGeometry, CylinderGeometry, EdgesGeometry, Group, LineBasicMaterial, LineSegments, Mesh, MeshBasicMaterial, Plane, Raycaster, SphereGeometry, Vector2, Vector3 } from "./vendor/three-0.188.0.js";

const JOINED = 0x5cc3a6, CUT = 0xf0a37a, NEAR = 13, STILL = 4, OFF = 17; // in pixels: how near a handle a press may be, how little the mouse moves in a mere press, and how far a handle stands off its side, so that a small piece is not all handles
const WAYS = [new Vector3(1, 0, 0), new Vector3(0, 1, 0), new Vector3(0, 0, 1)];

/* `pieceAt(body, triangle)`: which piece that is. Told: `onPick(id or null)`, `onHold()` when a handle or the piece is taken hold of,
   `onMove([x, y, z], step)`, how far it is from where it was then, `onPull(k, far, to, step)`, one side of it to a place, `onLeave()` when it
   is let go, and `onDelete()`. `step`: the round number of millimetres that fits how close one looks. */
export function hold(view, { pieceAt, onPick, onHold, onMove, onPull, onLeave, onDelete }) {
  const { scene, camera, canvas, by, draw, ahead } = view.inside, box = canvas.parentElement, ray = new Raycaster();
  const mark = new Group(), handles = new Group(), over = { depthTest: false, depthWrite: false, transparent: true };
  const shapes = { box: new BoxGeometry(1, 1, 1), round: new CylinderGeometry(0.5, 0.5, 1, 64) }, rims = Object.fromEntries(Object.entries(shapes).map(([k, g]) => [k, new EdgesGeometry(g, 30)]));
  const skin = new MeshBasicMaterial({ ...over, opacity: 0.16 }), rim = new LineBasicMaterial({ ...over }), knob = new MeshBasicMaterial({ ...over, color: 0xffffff }), ink = new MeshBasicMaterial({ ...over, color: 0x1a1c1b });
  const ball = new SphereGeometry(1, 16, 12), point = new ConeGeometry(1.3, 3, 20); point.rotateX(Math.PI / 2);
  const body = new Mesh(shapes.box, skin), line = new LineSegments(rims.box, rim); mark.add(body, line); mark.visible = handles.visible = false;
  /* One handle on each side, { k, far }, and the arrow that lifts, { lift }: each with a dark edge around it, to be seen on anything. */
  const grips = [0, 1, 2].flatMap((k) => [false, true].map((far) => ({ k, far }))).concat({ k: 2, lift: true }).map((g) => {
    const edge = new Mesh(g.lift ? point : ball, ink), top = new Mesh(g.lift ? point : ball, knob), it = new Group(); edge.scale.setScalar(1.3); edge.renderOrder = 11; top.renderOrder = 12; it.add(edge, top); handles.add(it);
    return { ...g, it };
  });
  body.renderOrder = 9; line.renderOrder = 10;
  scene.add(mark, handles);
  let piece = null, held = null, floor = null;

  /* ---- how large things are on the screen ---- */
  const perPixel = (at) => (2 * camera.position.distanceTo(at) * Math.tan((camera.fov * Math.PI) / 360)) / (canvas.clientHeight || 1);
  const middle = () => new Vector3(...piece.at).add(new Vector3(...piece.size).multiplyScalar(0.5));
  function step() { const n = perPixel(piece ? middle() : by.target) * 4, p = 10 ** Math.floor(Math.log10(n)); return Math.max(0.001, [1, 2, 5, 10].find((k) => k * p >= n * 0.999) * p); }
  function dress() {
    if (!piece) return;
    const m = middle(), looking = camera.getWorldDirection(new Vector3());
    for (const g of grips) {
      const at = m.clone(), wide = perPixel(m), end = g.lift || g.far ? 1 : -1;
      at.setComponent(g.k, m.getComponent(g.k) + end * (piece.size[g.k] / 2 + OFF * wide * (g.lift ? 3 : 1)));
      g.it.position.copy(at); g.it.scale.setScalar(perPixel(at) * (g.lift ? 5 : 5.5));
      g.it.visible = Math.abs(looking.getComponent(g.k)) < 0.96; // one that points straight at whoever looks can't be pulled
    }
  }
  ahead.push(dress);
  const onScreen = (v) => { const p = v.clone().project(camera), r = canvas.getBoundingClientRect(); return [r.x + ((p.x + 1) / 2) * r.width, r.y + ((1 - p.y) / 2) * r.height]; };
  function aim(e) { const r = canvas.getBoundingClientRect(); ray.setFromCamera(new Vector2(((e.clientX - r.x) / r.width) * 2 - 1, 1 - ((e.clientY - r.y) / r.height) * 2), camera); return ray.ray; }

  /* ---- what is under the mouse ---- */
  function gripAt(e) {
    if (!piece) return;
    dress();
    const near = grips.filter((g) => g.it.visible).map((g) => { const [x, y] = onScreen(g.it.position); return [Math.hypot(x - e.clientX, y - e.clientY), g]; }).sort((a, b) => a[0] - b[0])[0];
    return near?.[0] <= NEAR ? near[1] : undefined;
  }
  const seen = (e) => { aim(e); const bodies = view.inside.bodies(), hit = ray.intersectObjects(bodies, false)[0]; return hit && { id: pieceAt(bodies.indexOf(hit.object), hit.faceIndex), at: hit.point, far: hit.distance }; };
  /* Where the picked piece is under the mouse: on what is seen of it, or, of one that is cut out, wherever it would be. */
  function onPiece(e) {
    if (!piece) return;
    const hit = seen(e), own = ray.intersectObject(body, false)[0];
    return hit?.id === piece.id ? hit.at : own && (piece.does === "cut" || !hit || own.distance <= hit.far * 1.0001) ? own.point : undefined;
  }

  /* ---- taking hold, moving, letting go ---- */
  /* How far along one way the mouse is: the point there that comes nearest to the line one looks along. */
  function along(e, from, k) { const { origin, direction: d } = aim(e), w = from.clone().sub(origin), b = d.getComponent(k), of = 1 - b * b; return of < 1e-4 ? null : (b * w.dot(d) - w.getComponent(k)) / of; }
  const plane = new Plane();
  function onFloor(e) { return aim(e).intersectPlane(plane, new Vector3()); }
  function down(e) {
    if (e.button || held || e.target !== canvas) return;
    const grip = gripAt(e), at = !grip && onPiece(e);
    if (!grip && !at) { held = { press: [e.clientX, e.clientY] }; return; } // it is turned, or something else is picked
    e.stopPropagation(); // else it would be turned as well
    canvas.setPointerCapture(e.pointerId);
    held = { press: [e.clientX, e.clientY], piece, grip };
    if (grip) { held.from = grip.it.position.clone(); held.t = along(e, held.from, grip.k); held.was = grip.far ? piece.at[grip.k] + piece.size[grip.k] : piece.at[grip.k]; }
    else {
      const looking = camera.getWorldDirection(new Vector3());
      /* From the side the floor is a line, so then it is followed on an upright plane, and stays at its height all the same. */
      plane.setFromNormalAndCoplanarPoint(Math.abs(looking.z) > 0.15 ? WAYS[2] : looking.setZ(0).normalize(), at); held.floor = onFloor(e);
    }
  }
  function move(e) {
    if (!held?.piece) { if (!held && !e.buttons) canvas.style.cursor = gripAt(e) ? "move" : piece && onPiece(e) ? "move" : ""; return; }
    if (!held.moving) { if (Math.hypot(e.clientX - held.press[0], e.clientY - held.press[1]) < STILL) return; held.moving = true; onHold(); }
    const { grip } = held;
    if (grip) {
      const t = along(e, held.from, grip.k); if (t === null || held.t === null) return;
      if (grip.lift) onMove([0, 0, t - held.t], step()); else onPull(grip.k, grip.far, held.was + t - held.t, step());
    } else {
      const now = onFloor(e); if (!now || !held.floor || now.distanceTo(camera.position) > view.inside.round * 40) return; // the floor goes on to where the sky begins
      onMove([now.x - held.floor.x, now.y - held.floor.y, 0], step());
    }
  }
  function up(e) {
    const was = held; held = null; if (!was) return;
    if (was.moving) onLeave();
    else if (!was.grip && e.type === "pointerup" && Math.hypot(e.clientX - was.press[0], e.clientY - was.press[1]) < STILL) { const id = seen(e)?.id ?? null; if (id !== (piece?.id ?? null)) onPick(id); }
  }
  const key = (e) => { if (e.ctrlKey || e.metaKey || e.altKey || !piece) return; if (e.key === "Escape") { e.preventDefault(); onPick(null); } else if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); onDelete(); } };
  box.addEventListener("pointerdown", down, true); // ahead of the turning, which listens on the canvas itself
  canvas.addEventListener("pointermove", move); canvas.addEventListener("pointerup", up); canvas.addEventListener("pointercancel", up); canvas.addEventListener("keydown", key);

  /* A floor to see how high things stand and how large they are: squares of `size` millimetres. */
  function tellFloor([[x0, y0], [x1, y1]], size) {
    const lines = [], from = (n) => Math.floor(n / size - 2) * size, to = (n) => Math.ceil(n / size + 2) * size, [a, b, c, d] = [from(x0), to(x1), from(y0), to(y1)];
    for (let x = a; x <= b + size / 2; x += size) lines.push(x, c, 0, x, d, 0);
    for (let y = c; y <= d + size / 2; y += size) lines.push(a, y, 0, b, y, 0);
    const geometry = new BufferGeometry(); geometry.setAttribute("position", new BufferAttribute(new Float32Array(lines), 3));
    if (floor) { scene.remove(floor); floor.geometry.dispose(); } else floor = new LineSegments(geometry, new LineBasicMaterial({ color: 0x8a938e, transparent: true, opacity: 0.35 }));
    floor.geometry = geometry; scene.add(floor); draw();
  }
  return {
    floor: tellFloor,
    /* The piece to hold on to, as it is now, or null. */
    piece(now) {
      piece = now; mark.visible = handles.visible = !!now;
      if (now) {
        body.geometry = shapes[now.kind]; line.geometry = rims[now.kind]; for (const m of [skin, rim]) m.color.set(now.does === "cut" ? CUT : JOINED);
        mark.position.copy(middle());
        mark.rotation.set(now.kind === "round" && now.along === 2 ? Math.PI / 2 : 0, 0, now.kind === "round" && now.along === 0 ? Math.PI / 2 : 0);
        const [x, y, z] = now.size; mark.scale.set(...(now.kind === "box" || now.along === 1 ? [x, y, z] : now.along === 0 ? [y, x, z] : [x, z, y]));
        mark.updateMatrixWorld(true); dress();
      }
      draw();
    },
    /* Whether all of this piece is in the picture. */
    sees({ at, size }) { const r = canvas.getBoundingClientRect(); return [0, 1, 2, 3, 4, 5, 6, 7].every((n) => { const [x, y] = onScreen(new Vector3(...at.map((c, k) => c + ((n >> k) & 1) * size[k]))); return x > r.x && x < r.right && y > r.y && y < r.bottom; }); },
    /* Where these are on the page, for the checks: a handle, "x+" to "z-", the arrow, "lift", or a place in millimetres. */
    where: (what) => { if (Array.isArray(what)) return onScreen(new Vector3(...what)); dress(); const g = grips.find((g) => (what === "lift" ? g.lift : !g.lift && "xyz"[g.k] === what[0] && g.far === (what[1] === "+"))); return g.it.visible && handles.visible ? onScreen(g.it.position) : null; },
    close() {
      box.removeEventListener("pointerdown", down, true); ahead.splice(ahead.indexOf(dress), 1); scene.remove(mark, handles); if (floor) { scene.remove(floor); floor.geometry.dispose(); floor.material.dispose(); }
      for (const it of [...Object.values(shapes), ...Object.values(rims), skin, rim, knob, ink, ball, point]) it.dispose();
    },
  };
}
