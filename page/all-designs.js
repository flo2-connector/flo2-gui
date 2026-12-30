/* The page over all of a person's designs, flo2.io/account/dashboard: what is being worked and by whom, and every design with when it was last
   worked and what changed since the person last pressed "Seen" (dec:how-the-page-over-all-of-a-persons-designs-works-in-detail-2026-12-30 in the
   flo2-gui design). It only shows: a design is opened from here, and changed there. It is read when it is opened and on "Read again", never by itself. */
import { overviewInFlo2 } from "./flo2.js";
import { $, el, button, say, trouble, asked, addressOf, linkTo, showTrail } from "./common.js";
import { ago, minute, whoWorked, lastWrote, forWhat, lastWorked, whatChanged, whereItIs, designsOf } from "./overview-words.js";

const NAME = "All my designs", LONG_WORK = 12;
const PAGE = new URL(".", import.meta.url).pathname; // where a design's own page is: this one may stand at an address of its own
const to = (design, more = {}) => PAGE + addressOf({ design, ...more }), way = () => [{ name: NAME, href: location.pathname + location.search, before: 0 }];
let all = null, work = [], days = 1, whole = false, hub = asked.get("hub") ?? "";

const box = { hubs: el("label", { className: "beside" }), work: el("section", { id: "work", ariaLabel: "Being worked" }), designs: el("section", { id: "designs", ariaLabel: "All your designs" }) };

function showWork() {
  const its = designsOf(all, hub), shown = new Map([...its.recent, ...its.quiet].map((d) => [d.graphId, d.name])), rows = work.filter((w) => shown.has(w.design));
  const one = (w) => el("li", {}, linkTo("", to(w.design, { view: "records", record: w.record?.id }), way, { className: "record" }));
  const list = el("ul", { className: "list" }, (whole ? rows : rows.slice(0, LONG_WORK)).map((w) => {
    const li = one(w);
    li.firstChild.append(el("span", {}, el("b", { textContent: shown.get(w.design) }), ` · ${whoWorked(w)}`), el("span", { className: "quiet note", textContent: lastWrote(w, all.read_at) }), el("span", { className: "quiet note", textContent: forWhat(w) }));
    return li;
  }));
  box.work.replaceChildren(el("h2", { textContent: "Being worked" }),
    el("p", { className: "quiet", textContent: `Who changed a design in the last ${days === 1 ? "day" : "week"}. Whether they are still at it, flo2 does not know.` }),
    rows.length ? list : el("p", { textContent: `Nothing was changed in the last ${days === 1 ? "day" : "week"}.` }),
    el("div", { className: "actions" }, ...(rows.length > LONG_WORK && !whole ? [button(`Show all ${rows.length}`, () => { whole = true; showWork(); })] : []), button(days === 1 ? "Show a week" : "Show only a day", (e) => showDays(days === 1 ? 7 : 1, e.target))));
}
async function showDays(n, pressed) {
  pressed.disabled = true;
  try { work = await overviewInFlo2.work(n); days = n; whole = false; showWork(); } catch (e) { pressed.disabled = false; say(e.message); }
}

function row(d) {
  const news = whatChanged(d);
  return el("li", { className: "design" },
    el("div", {}, linkTo(d.name, to(d.graphId, { view: "records" }), way, { className: "name" }),
      el("p", { className: "quiet", textContent: [lastWorked(d, all), ...whereItIs(d, all.hubs)].join(" · ") }),
      news ? el("p", { className: "fresh", textContent: news }) : null),
    el("div", { className: "actions" }, linkTo("Records", to(d.graphId, { view: "records" }), way, { ariaLabel: `Records of ${d.name}` }), linkTo("Drawing", to(d.graphId), way, { ariaLabel: `Drawing of ${d.name}` })));
}
function showDesigns() {
  const { recent, quiet } = designsOf(all, hub), rows = (its) => el("ul", { className: "designs" }, its.map(row));
  const since = all.seen ? `Changes are counted since you pressed Seen, ${minute(all.seen)}.` : "Press Seen, and from then on each design says how much changed in it, and how much of that others changed.";
  box.designs.replaceChildren(el("h2", { textContent: hub ? `The designs of ${hub}` : "All your designs" }),
    ...(all.designs.length ? [el("div", { className: "actions" }, button("Seen", seen, { id: "seen" }), el("span", { className: "quiet", textContent: since }))] : []),
    recent.length ? rows(recent) : el("p", { textContent: all.designs.length ? "None was worked in the last month." : "You have no designs in flo2 yet." }),
    ...(quiet.length ? [el("details", { open: !recent.length }, el("summary", { textContent: `Not worked for a month: ${quiet.length}` }), rows(quiet))] : []));
}
/* What was on the page when it was read is seen; what was written since then still counts, though the page does not show it yet. */
async function seen(e) {
  e.target.disabled = true;
  try {
    all.seen = await overviewInFlo2.saw(all.read_at);
    for (const d of all.designs) d.changed = { all: 0, others: 0 };
    showDesigns();
    $("seen").focus();
  } catch (x) { e.target.disabled = false; say(x.message); }
}

function showHubs() {
  if (hub && !all.hubs.some((h) => h.name === hub)) hub = "";
  const pick = el("select", { onchange: () => {
    hub = pick.value; whole = false;
    history.replaceState(history.state, "", location.pathname + (addressOf({ hub: hub || undefined }).replace(/^\?$/, "")));
    showWork(); showDesigns();
  } }, new Option("All of them", ""), ...all.hubs.map((h) => new Option(h.name, h.name, false, h.name === hub)));
  box.hubs.replaceChildren("Designs of the hub", pick);
  box.hubs.hidden = !all.hubs.length;
}
async function read() {
  $("again").disabled = true;
  $("kept").textContent = "Reading…";
  try {
    const next = await overviewInFlo2.all(), week = days > 1 ? await overviewInFlo2.work(days) : null;
    all = next; work = week ?? next.work;
    showHubs(); showWork(); showDesigns();
    $("all").replaceChildren(box.hubs, box.work, box.designs);
  } catch (e) {
    if (all) say(e.message); else $("all").replaceChildren(...trouble(e));
  }
  $("kept").textContent = all ? `Read ${minute(all.read_at)}` : "";
  $("again").disabled = false;
}

showTrail([{ name: NAME, go() {} }]);
$("again").onclick = read;
await read();
if (asked.has("check")) window.page = { get all() { return all; }, read };
