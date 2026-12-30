/* The words of the page over all of a person's designs (all-designs.js), and what it makes of what flo2 gives: nothing here touches the page. */
import { appOf } from "./record-words.js";

const MINUTE = 60_000, HOUR = 60 * MINUTE, DAY = 24 * HOUR, QUIET_AFTER = 30 * DAY;
const many = (n, one, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;
export const day = (at) => new Date(at).toLocaleDateString(undefined, { dateStyle: "medium" });
export const minute = (at) => new Date(at).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
/* How long before `read`, when the page was read: it does not move by itself, so "now" is the reading. */
export function ago(at, read) {
  const ms = Date.parse(read) - Date.parse(at);
  return ms < MINUTE ? "just now" : ms < HOUR ? `${many(Math.floor(ms / MINUTE), "minute")} ago` : ms < DAY ? `${many(Math.floor(ms / HOUR), "hour")} ago` : ms < 7 * DAY ? `${many(Math.floor(ms / DAY), "day")} ago` : `on ${day(at)}`;
}

/* An id is made of the words its writer gave it; without them, one made by a program, there are none to show. */
export function wordsOfId(id) {
  const words = id.replace(/^.*?:/, "").replace(/-\d{4}-\d\d-\d\d$/, "");
  return /[a-z]{3}/i.test(words) && !/^[0-9a-f-]{8,}$/i.test(words) ? words.replace(/[-_:]+/g, " ").trim() : "";
}
const quoted = (record) => { const w = record && (record.name ?? wordsOfId(record.id)); return w ? `“${w}”` : ""; };

export const whoWorked = (w) => `${w.mine ? "You" : w.by}${w.app ? `, with ${appOf(w.app)}` : ""}`;
export const lastWrote = (w, read) => `${quoted(w.record) ? `Last changed ${quoted(w.record)},` : "Last changed"} ${ago(w.at, read)} · ${many(w.writes, "change")}`;
export const forWhat = (w) => { const words = w.increment && wordsOfId(w.increment); return words ? `For the increment “${words}”` : ""; };

export const lastWorked = (d, { read_at, since }) => (d.last ? `Last worked ${ago(d.last.at, read_at)} by ${d.last.mine ? "you" : d.last.by}` : `Not changed since ${day(`${since}T12:00`)}, when flo2 began to keep this`);
export const whatChanged = ({ changed: c }) => (!c?.all ? "" : `${many(c.all, "change")}${!c.others ? "" : c.others === c.all ? ", all by others" : `, ${c.others} by others`}`);
const inHubs = (names) => `In the ${names.length > 1 ? "hubs" : "hub"} ${names.join(", ")}`;
/* In which hubs it is, and what else is to be known before it is opened. */
export const whereItIs = (d, hubs) => [
  ...hubs.filter((h) => h.design === d.graphId).map((h) => `The hub ${h.name} itself`),
  ...(hubs.some((h) => h.designs.includes(d.graphId)) ? [inHubs(hubs.filter((h) => h.designs.includes(d.graphId)).map((h) => h.name))] : []),
  ...(d.role === "owner" ? [] : ["Shared with you"]),
  ...(d.being_moved ? ["Being moved just now"] : d.not_available_now ? ["Not available just now"] : []),
];

/* The designs of one hub, itself among them, or all; the last worked first. { recent, quiet }: worked in the last month, and not. */
export function designsOf({ designs, hubs, read_at }, hub) {
  const its = hub && hubs.find((h) => h.name === hub), inIt = (d) => !its || its.design === d.graphId || its.designs.includes(d.graphId);
  const all = designs.filter(inIt).sort((a, b) => (b.last?.at ?? "").localeCompare(a.last?.at ?? "") || a.name.localeCompare(b.name));
  const isQuiet = (d) => !d.last || Date.parse(read_at) - Date.parse(d.last.at) > QUIET_AFTER;
  return { recent: all.filter((d) => !isQuiet(d)), quiet: all.filter(isQuiet) };
}
