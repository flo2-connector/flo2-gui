/* Saves a drawing to flo2 as a new design of the person signed in. The one file that talks to anything but this browser. */
const CLERK = { src: "https://clerk.flo2.io/npm/@clerk/clerk-js@6/dist/clerk.browser.js", key: "pk_live_Y2xlcmsuZmxvMi5pbyQ" }; // the key is public by design
const LONGEST = 60000, RESUME = "flo2-save-after-sign-in";

/* flo2's sign-in, fetched when it is first needed. */
async function signIn() {
  if (!window.Clerk) {
    if (location.hostname !== "flo2.io") throw new Error("Saving to flo2 works on flo2.io. This copy of the page keeps the drawing in this browser only.");
    await new Promise((done, failed) => {
      const s = Object.assign(document.createElement("script"), { src: CLERK.src, crossOrigin: "anonymous", onload: done, onerror: () => failed(new Error("The sign-in service did not load. Check your connection, then save again.")) });
      s.dataset.clerkPublishableKey = CLERK.key;
      document.head.append(s);
    });
  }
  await window.Clerk.load();
  return window.Clerk;
}

/* Back from signing in, having pressed Save before it. Said once. */
export function pressedBeforeSignIn() {
  const yes = sessionStorage.getItem(RESUME);
  sessionStorage.removeItem(RESUME);
  return !!yes;
}

/* What came of it: { design: { name, id } }, { asked: true } when the person was sent to sign in, { why, savedAs? } when it was not
   saved. Asking again is always safe: flo2 makes one design of one drawing. */
export async function saveToFlo2(drawing) {
  let clerk, token;
  try {
    clerk = await signIn();
    token = await clerk.session?.getToken();
  } catch (e) { return { why: e.message }; }
  const askThem = () => { sessionStorage.setItem(RESUME, "1"); clerk.redirectToSignIn({ signInForceRedirectUrl: location.href, signUpForceRedirectUrl: location.href }); return { asked: true }; };
  if (!token) return askThem();
  let answer, said;
  try {
    answer = await fetch("/api/drawings", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: JSON.stringify({ id: drawing.id, top: drawing.top }), signal: AbortSignal.timeout(LONGEST) });
    said = (await answer.json().catch(() => null)) || {};
  } catch { return { why: "flo2 did not answer, so it is not known whether this was saved. Save again: it never makes a second design of one drawing." }; }
  if (answer.status === 401) return askThem();
  if (answer.ok && said.design) return { design: said.design };
  return { why: said.error || `flo2 could not save this just now (${answer.status}). Your drawing is still here. Try again in a minute.`, savedAs: said.saved_as };
}
