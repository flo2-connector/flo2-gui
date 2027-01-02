/* Everything the page asks of flo2, for the person signed in: save a drawing as a new design, open a design they have, change it,
   keep where its boxes sit, and list their designs. The one file that talks to anything but this browser. */
const CLERK = { src: "https://clerk.flo2.io/npm/@clerk/clerk-js@6/dist/clerk.browser.js", key: "pk_live_Y2xlcmsuZmxvMi5pbyQ" }; // the key is public by design
const LONGEST = 60000, LONGEST_FILE = 15 * 60000, RESUME = "flo2-save-after-sign-in";

/* flo2's sign-in, fetched when it is first needed. */
async function clerk() {
  if (!window.Clerk) {
    if (location.hostname !== "flo2.io") throw new Error("Saving to flo2 and opening from it works on flo2.io. This copy of the page keeps a drawing in this browser only.");
    await new Promise((done, failed) => {
      const s = Object.assign(document.createElement("script"), { src: CLERK.src, crossOrigin: "anonymous", onload: done, onerror: () => failed(new Error("The sign-in service did not load. Check your connection, then try again.")) });
      s.dataset.clerkPublishableKey = CLERK.key;
      document.head.append(s);
    });
  }
  await window.Clerk.load();
  return window.Clerk;
}
export async function signIn() { (await clerk()).redirectToSignIn({ signInForceRedirectUrl: location.href, signUpForceRedirectUrl: location.href }); }

/* { status, said }: 401 when nobody is signed in, 0 when flo2 did not answer. Throws, with a sentence for the person, when there is no
   signing in from here. */
async function ask(path, body) {
  const token = await (await clerk()).session?.getToken();
  if (!token) return { status: 401, said: {} };
  const text = body && JSON.stringify(body);
  try {
    // keepalive: a box moved just before the page is closed still finds its place. A browser takes only a short one so.
    const answer = await fetch(path, { method: body ? "POST" : "GET", headers: { authorization: `Bearer ${token}`, ...(body ? { "content-type": "application/json" } : {}) }, body: text, keepalive: !!text && text.length < 20000, signal: AbortSignal.timeout(LONGEST) });
    return { status: answer.status, said: (await answer.json().catch(() => null)) || {} };
  } catch { return { status: 0, said: {} }; }
}
/* What flo2 said, or an Error with a sentence for the person; `signIn` is on it when that is what is missing. */
async function told(path, body) {
  const { status, said } = await ask(path, body);
  if (status === 200) return said;
  if (status === 401) throw Object.assign(new Error("Sign in to flo2 to see your designs."), { signIn: true });
  throw new Error(said.error || (status ? `flo2 could not do this just now (${status}). Try again in a minute.` : "flo2 did not answer. Check your connection, then try again."));
}

/* Back from signing in, having pressed Save before it. Said once. */
export function pressedBeforeSignIn() {
  const yes = sessionStorage.getItem(RESUME);
  sessionStorage.removeItem(RESUME);
  return !!yes;
}

/* What came of it: { design: { name, id } }, { asked: true } when the person was sent to sign in, { why, savedAs? } when it was not
   saved. Asking again is always safe: flo2 makes one design of one drawing. Someone back from signing in who did not is not sent there
   again: they came back for their drawing. */
export async function saveToFlo2(drawing, { back = false } = {}) {
  let answer;
  try { answer = await ask("/api/drawings", { id: drawing.id, about: drawing.about, needs: drawing.needs, top: drawing.top }); } catch (e) { return { why: e.message }; }
  const { status, said } = answer;
  if (status === 401 && back) return { why: "Not saved: you are not signed in to flo2. Your drawing is still here. Press Save to flo2 when you want to sign in." };
  if (status === 401) { sessionStorage.setItem(RESUME, "1"); await signIn(); return { asked: true }; }
  if (!status) return { why: "flo2 did not answer, so it is not known whether this was saved. Save again: it never makes a second design of one drawing." };
  if (said.design) return { design: said.design };
  return { why: said.error || `flo2 could not save this just now (${status}). Your drawing is still here. Try again in a minute.`, savedAs: said.saved_as };
}

/* The person's designs, and those shared with them: [{ name, graphId, ... }]. */
export const myDesigns = async () => (await told("/api/designs")).designs;
/* Their hubs, and those shared with them: [{ name, design?: { graphId, ... }, ... }]. */
export const myHubs = async () => (await told("/api/hubs")).hubs;
/* A hub in flo2, by the id of its own design or by its name: only opened, never saved to (docs/load-and-save.md). */
export const hubInFlo2 = (hub) => ({ open: () => told(`/api/hub-drawings/${encodeURIComponent(hub)}`) });

/* The records of a design in flo2, and what a person enters there (docs/load-and-save.md). */
export function recordsInFlo2(design) {
  const get = (what = "") => told(`/api/design-records/${encodeURIComponent(design)}${what}`), about = (id) => `?id=${encodeURIComponent(id)}`;
  return {
    list: () => get(),
    kind: async (kind) => (await get(`/kind?kind=${encodeURIComponent(kind)}`)).rows,
    find: async (words) => (await get(`/find?words=${encodeURIComponent(words)}`)).ids,
    record: async (id) => (await get(`/record${about(id)}`)).record,
    history: (id) => get(`/history${about(id)}`),
    /* What came of it: { said, record? } when it is in the design, { clash, error } when somebody changed the same thing meanwhile. Else it
       throws a sentence for the person, with `unknown` on it when some of it may be in the design. Sending the same again is always safe. */
    async enter(act, body) {
      const { status, said } = await ask(`/api/design-records/${encodeURIComponent(design)}/${act}`, body);
      if (status === 200 || (status === 409 && said.clash)) return said;
      if (status === 401) throw Object.assign(new Error("Not saved: you are not signed in to flo2. What you typed is here again when you are back."), { signIn: true });
      if (!status) throw Object.assign(new Error("flo2 did not answer, so it is not known whether this was saved. Press it again: nothing is entered twice."), { unknown: true });
      throw Object.assign(new Error(said.error || `flo2 could not save this just now (${status}). Press it again in a minute: nothing is entered twice.`), { unknown: status >= 500 });
    },
    /* What changing numbers of the design would do to what is worked out from them: [{ id, was, now }]. Nothing is saved. */
    tryNumbers: async (numbers) => (await told(`/api/design-records/${encodeURIComponent(design)}/try-number`, { numbers })).tried,
    /* What is in one of its files. */
    file: (name) => fileInFlo2(design, name),
    /* The names of the files the design has. */
    files: async () => (await told(`/api/files/${encodeURIComponent(design)}`)).files.filter((f) => !f.record).map((f) => f.name),
    /* Put a file of this device in the design, under a name. The same file and name again is no second one. */
    async keepFile(file, name) {
      const token = await (await clerk()).session?.getToken();
      if (!token) throw Object.assign(new Error("Not saved: you are not signed in to flo2. What you typed is here again when you are back; pick the file again."), { signIn: true });
      let answer;
      try { answer = await fetch(`/api/files/${encodeURIComponent(design)}/${encodeURIComponent(name)}`, { method: "PUT", headers: { authorization: `Bearer ${token}`, "content-type": "application/octet-stream" }, body: file, signal: AbortSignal.timeout(LONGEST_FILE) }); }
      catch { throw new Error("The file did not get through, and nothing else was saved. Check your connection, then save again."); }
      if (!answer.ok) throw new Error((await answer.json().catch(() => null))?.error || `flo2 could not take the file just now (${answer.status}), and nothing else was saved. Try again in a minute.`);
    },
  };
}

/* The shapes a design holds: [{ file, bytes, modified, boxes: [{ id, name }] }]; none from a flo2 that does not tell them yet. */
export async function shapesInFlo2(design) {
  const { status, said } = await ask(`/api/design-records/${encodeURIComponent(design)}/shapes`);
  if (status === 200) return said.shapes ?? [];
  if (status === 404) return [];
  throw new Error("Whether its parts have shapes could not be read just now. Open the design again in a minute.");
}
/* What is in one of its files. `until`: a signal that says nobody waits for it any more, where there is one. */
export async function fileInFlo2(design, name, until) {
  const { link } = await told(`/api/files/${encodeURIComponent(design)}/${encodeURIComponent(name)}/link`);
  const answer = await fetch(new URL(link).pathname, { signal: AbortSignal.any([...(until ? [until] : []), AbortSignal.timeout(LONGEST_FILE)]) }).catch(() => null); // at this same address, wherever the link says flo2 is
  if (!answer?.ok) throw new Error("The file did not get through. Check your connection, then open it again.");
  return answer.arrayBuffer();
}

/* Who is signed in, so that what one person left in this browser is not shown to another. */
export const whoIsIt = () => window.Clerk?.user?.id ?? "";

/* A design in flo2 as a place a drawing is opened from and saved to (docs/load-and-save.md). save() keeps where its boxes sit. Everything
   else a person changes goes in with change(), all of one save at once. */
export function designInFlo2(id) {
  const at = `/api/drawings/${encodeURIComponent(id)}`;
  let there = new Set(); // the boxes flo2 has, whose places it keeps
  const opened = ({ design, may_move, about, top, not_drawn, taken_out, waiting_for_a_chat, parts_elsewhere = [] }) => {
    there = new Set();
    (function each(l) { for (const b of l.boxes) { there.add(b.id); if (b.inside) each(b.inside); } })(top);
    return { id: design.id, about, top, opened: { name: design.name, id: design.id, mayChange: may_move, notDrawn: not_drawn, takenOut: taken_out, waiting: waiting_for_a_chat, partsElsewhere: parts_elsewhere } };
  };
  return {
    async open() { return { drawing: opened(await told(at)) }; },
    async save(drawing, before) {
      const places = {}, old = new Map();
      (function each(l) { for (const b of l.boxes) { old.set(b.id, b); if (b.inside) each(b.inside); } })(before.top);
      (function each(l) {
        for (const b of l.boxes) {
          const o = old.get(b.id);
          if (there.has(b.id) && (b.x !== o?.x || b.y !== o?.y)) places[b.id] = { x: b.x, y: b.y };
          if (b.inside) each(b.inside);
        }
      })(drawing.top);
      if (Object.keys(places).length) await told(`${at}/places`, { places });
    },
    /* What came of it: { drawing, made } when it is in the design, { behind, confirm } when more goes with what is taken out than the
       picture shows, { clashes, made, written } when something was changed elsewhere. Else it throws a sentence for the person, with
       `unknown` on it when some of it may be in the design. Sending the same again is always safe. */
    async change(changes) {
      const { status, said } = await ask(`${at}/changes`, changes);
      if (status === 200) return { drawing: opened(said), made: said.made };
      if (status === 409 && (said.behind || said.clashes)) return said;
      if (status === 401) throw Object.assign(new Error("Not saved: you are not signed in to flo2. Your changes stay in this browser, and are here again when you are back."), { signIn: true });
      if (!status) throw Object.assign(new Error("flo2 did not answer, so it is not known whether this was saved. Save again: nothing is saved twice."), { unknown: true });
      throw Object.assign(new Error(said.error || `flo2 could not save this just now (${status}). Save again in a minute: nothing is saved twice.`), { unknown: status >= 500 });
    },
    onChangedElsewhere() {}, // flo2 compares each save with the design as it is then
  };
}
