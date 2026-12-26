/* Everything the page asks of flo2, for the person signed in: save a drawing as a new design, open a design they have, keep where its
   boxes sit, and list their designs. The one file that talks to anything but this browser. */
const CLERK = { src: "https://clerk.flo2.io/npm/@clerk/clerk-js@6/dist/clerk.browser.js", key: "pk_live_Y2xlcmsuZmxvMi5pbyQ" }; // the key is public by design
const LONGEST = 60000, RESUME = "flo2-save-after-sign-in";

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
  try { answer = await ask("/api/drawings", { id: drawing.id, about: drawing.about, top: drawing.top }); } catch (e) { return { why: e.message }; }
  const { status, said } = answer;
  if (status === 401 && back) return { why: "Not saved: you are not signed in to flo2. Your drawing is still here. Press Save to flo2 when you want to sign in." };
  if (status === 401) { sessionStorage.setItem(RESUME, "1"); await signIn(); return { asked: true }; }
  if (!status) return { why: "flo2 did not answer, so it is not known whether this was saved. Save again: it never makes a second design of one drawing." };
  if (said.design) return { design: said.design };
  return { why: said.error || `flo2 could not save this just now (${status}). Your drawing is still here. Try again in a minute.`, savedAs: said.saved_as };
}

/* The person's designs, and those shared with them: [{ name, graphId, ... }]. */
export const myDesigns = async () => (await told("/api/designs")).designs;

/* A design in flo2 as a place a drawing is opened from and saved to (docs/load-and-save.md). What is saved is where its boxes sit, and
   nothing else: its words, boxes and wires are changed in a chat. */
export function designInFlo2(id) {
  const at = `/api/drawings/${encodeURIComponent(id)}`;
  return {
    async open() {
      const { design, may_move, about, top, not_drawn } = await told(at);
      return { drawing: { id: design.id, about, top, opened: { name: design.name, id: design.id, mayMove: may_move, notDrawn: not_drawn } } };
    },
    async save(drawing, before) {
      const places = {};
      (function moved(now, was) {
        const old = new Map(was.boxes.map((b) => [b.id, b]));
        for (const b of now.boxes) {
          const o = old.get(b.id);
          if (b.x !== o.x || b.y !== o.y) places[b.id] = { x: b.x, y: b.y };
          if (b.inside) moved(b.inside, o.inside);
        }
      })(drawing.top, before.top);
      if (Object.keys(places).length) await told(`${at}/places`, { places });
    },
    onChangedElsewhere() {}, // it is read again when the page is opened again
  };
}
