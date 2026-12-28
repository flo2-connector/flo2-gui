/* What the page of a design and the page of a hub share: making things on the page, addresses and the way one was reached by, and the
   list to open something from. */
import { myDesigns, myHubs, signIn } from "./flo2.js";

export const $ = (id) => document.getElementById(id);
export const el = (tag, props, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids.flat(Infinity).filter((k) => k != null)); return n; };
export const button = (textContent, onclick, more) => el("button", { type: "button", textContent, onclick, ...more });
export const list = (items) => el("ul", { className: "list" }, items.map((b) => el("li", {}, b)));
export const viewOnly = matchMedia("(pointer: coarse) and (hover: none)").matches; // a design is edited on a computer and viewed on a phone

let quiet;
export function say(text, { stay = false } = {}) { $("message").textContent = text; clearTimeout(quiet); if (!stay) quiet = setTimeout(() => ($("message").textContent = ""), 7000); }
/* A sentence to say in a chat, with a button that copies it. */
export const toSay = (ask) => [el("p", { className: "said", textContent: ask }),
  el("div", { className: "actions" }, button("Copy", (e) => navigator.clipboard.writeText(ask).then(() => (e.target.textContent = "Copied"), () => say("This browser did not allow copying. Select the words instead."))))];
/* What went wrong with flo2, in the side panel, with the way to sign in when that is what is missing. */
export const trouble = (e) => [el("p", { textContent: e.message }), e.signIn ? el("div", { className: "actions" }, button("Sign in", () => signIn().catch((x) => say(x.message, { stay: true })))) : null].filter(Boolean);

/* ---- addresses ---- */
export const asked = new URLSearchParams(location.search);
/* ?design=<id> or ?hub=<id or name>, with `in`: the box that is looked into. */
export const addressOf = (where) => "?" + Object.entries({ ...where, ...(asked.has("check") ? { check: "" } : {}) }).filter(([, v]) => v !== undefined).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join("&").replace("check=", "check");
/* Whether an address is this one: the browser writes some letters of it, such as an apostrophe, its own way. */
export const isHere = (to) => String(new URLSearchParams(to)) === String(new URLSearchParams(location.search));
/* Another design in flo2: a hub's own opens as its hub. */
export const openOther = ({ id, hub }) => addressOf(hub ? { hub: id } : { design: id });

/* The boxes looked into to be inside this one, outermost first; none when it is not there, or can't be looked into. */
export function pathTo(id, level) {
  for (const b of level.boxes) {
    if (!b.inside) continue;
    if (b.id === id) return [id];
    const further = pathTo(id, b.inside);
    if (further.length) return [b.id, ...further];
  }
  return [];
}

/* The names passed on the way to here, outermost first: [{ name, href, before }], `before` being how many of them
   were passed before that page. They belong to this entry of the browser's history, so Back and
   a reload find them again; an address opened by itself has none. The page that is left hands them to the next one through the tab. */
const NEXT = "flo2-way-to-the-next";
const handed = JSON.parse(sessionStorage.getItem(NEXT) || "null");
sessionStorage.removeItem(NEXT);
if (handed && isHere(handed.to)) history.replaceState({ ...history.state, way: handed.way }, "");
export const wayHere = history.state?.way ?? [];
/* The way on from this page: `steps` are this page's own, [{ name, href }]. */
export const wayOnFrom = (steps) => [...wayHere, ...steps.map((s) => ({ ...s, before: wayHere.length }))];
export function goTo(to, way) { sessionStorage.setItem(NEXT, JSON.stringify({ to, way })); location.assign(to); }
/* A link that goes there with the names; opened in another tab it is a link like any other. */
export const linkTo = (textContent, to, way, more) => el("a", { href: to, textContent, onclick: (e) => { if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return; e.preventDefault(); goTo(to, way()); }, ...more });

/* The trail at the top: the names passed on the way, then `steps`, [{ name, go }], the last of them where the person is. */
export function showTrail(steps) {
  const all = [...wayHere.map(({ name, href, before }) => linkTo(name, href, () => wayHere.slice(0, before))), ...steps.map(({ name, go }, i) => (i === steps.length - 1 ? el("span", { ariaCurrent: "page", textContent: name }) : button(name, go)))];
  $("trail").replaceChildren(...all.flatMap((x, i) => (i ? ["›", x] : [x])));
}

/* The two views of a design, "Drawing" and "Records", with the one the person is in marked. `other`: where the other view is to open, so that
   what is picked in one is picked in the other. */
export function showViews(on, other) {
  const words = { drawing: "Drawing", records: "Records" }, to = addressOf({ design: other.design, view: on === "drawing" ? "records" : undefined, ...other });
  $("views").replaceChildren(...Object.keys(words).map((v) => (v === on ? el("span", { ariaCurrent: "page", textContent: words[v] }) : linkTo(words[v], to, () => wayHere))));
  $("views").hidden = false;
}

/* ---- the person's hubs and designs ---- */
/* In the side panel. `also`: what else can be opened, beside them. */
export async function choose(here, also) {
  const hubs = el("div"), designs = el("div", {}, el("p", { className: "quiet", textContent: "Looking for your designs…" }));
  $("panel").replaceChildren(...[el("h2", { textContent: "Open" }), also, hubs, designs].filter(Boolean));
  const links = (them) => list(them.map(({ name, to }) => el("a", { href: to, textContent: name, ...(to === here ? { ariaCurrent: "page" } : {}) })));
  /* Told by themselves, so that designs are listed though hubs could not be. */
  const [mine, theirs] = await Promise.allSettled([myDesigns(), myHubs()]);
  if (mine.status === "rejected") { designs.replaceChildren(...trouble(mine.reason)); return; }
  const found = [...mine.value].sort((a, b) => a.name.localeCompare(b.name)).map((d) => ({ name: d.name, to: addressOf({ design: d.graphId }) }));
  const shown = theirs.status === "fulfilled" ? theirs.value.map((h) => ({ name: h.name, to: addressOf({ hub: h.design?.graphId ?? h.name }) })) : null;
  if (!shown) hubs.replaceChildren(el("p", { className: "quiet", textContent: "Your hubs could not be listed just now." }));
  else if (shown.length) hubs.replaceChildren(el("h3", { textContent: "Hubs" }), links(shown));
  designs.replaceChildren(...(shown?.length ? [el("h3", { textContent: "Designs" })] : []), found.length ? links(found) : el("p", { className: "quiet", textContent: "You have no designs in flo2 yet." }));
}
