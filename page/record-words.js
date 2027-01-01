/* The words for a design's records: what each kind, status, text and link is called in plain language. The engine's own names stand here and
   nowhere else on the page, and one it has and this file has not is shown by its own name, so that nothing is hidden. No id is ever shown. */
export const LISTED = ["Requirement", "Capability", "Component", "Interface", "Constraint", "Decision"];
/* one, many; `drawn`: it can stand on the drawing */
const KINDS = {
  Requirement: ["Requirement", "Requirements"], Capability: ["Capability", "Capabilities", { drawn: true }], Component: ["Component", "Components", { drawn: true }],
  Interface: ["Interface", "Interfaces", { drawn: true }], Constraint: ["Constraint", "Constraints"], Decision: ["Decision", "Decisions"],
  Verification: ["Test or check", "Tests and checks"], Artifact: ["Thing made", "Things made"], Question: ["Question", "Questions"], DesignRule: ["Rule", "Rules"],
  Actor: ["Person or outside system", "People and outside systems", { drawn: true }], Flow: ["Flow", "Flows"], Resource: ["Resource", "Resources"], Environment: ["Place it works in", "Places it works in"],
  EnvironmentRule: ["Rule of a place", "Rules of a place"], DesignEpoch: ["Increment", "Increments"], Release: ["Release", "Releases"], ChangeEvent: ["History entry", "History entries"], TemporalFact: ["Finding", "Findings"],
  Fragment: ["Piece of text", "Pieces of text"], Inference: ["Step of reasoning", "Steps of reasoning"], DriftEvent: ["Difference found", "Differences found"], DimensionAssessment: ["Quality judged", "Qualities judged"],
  DimensionObservation: ["Quality seen", "Qualities seen"], ReadinessAssessment: ["Readiness", "Readiness"], Project: ["The design itself", "The design itself"], Contributor: ["Who works on it", "Who works on it"],
};
export const oneOf = (kind) => KINDS[kind]?.[0] ?? kind, manyOf = (kind) => KINDS[kind]?.[1] ?? kind, isDrawn = (kind) => !!KINDS[kind]?.[2]?.drawn;

const plain = (word) => word.replace(/_/g, " ");
const STATUS = { in_progress: "being built", realized: "built", passing: "passed", failing: "failed", asked: "not answered yet" };
export const statusOf = (r) => (r.idea ? "idea" : r.status ? STATUS[r.status] ?? plain(r.status) : "");

export const statusInWords = (status) => STATUS[status] ?? plain(status);
/* The field that holds what a record of a kind says, of the kinds whose words are changed here. */
export const wordsKeyOf = (kind) => ({ Decision: "decision", Requirement: "statement", Constraint: "statement" })[kind];

/* How a test was done, as a person picks it, the usual one first. */
export const HOW = [["test", "Tried it out"], ["measurement", "Measured it"], ["inspection", "Looked it over"], ["observation", "Watched it in use"], ["demonstration", "Showed it at work"], ["analysis", "Worked it out"], ["simulation", "Simulated it"], ["review", "Had it reviewed"]];
/* What came of a test, in a line. */
export const resultOf = ({ status, on, out }, day) => [status ? STATUS[status] ?? plain(status) : "no result yet", on && /^\d{4}-\d\d-\d\d/.test(on) ? day(`${on.slice(0, 10)}T12:00`) : "", out ? `“${out.length > 200 ? `${out.slice(0, 200).trimEnd()}…` : out}”` : ""].filter(Boolean).join(" · ");

/* The texts of a record in the order they are read; the first is what it says, and stands without a heading. */
const TEXTS = [["statement"], ["decision"], ["description"], ["purpose"], ["summary"], ["intent"], ["objective", "What it is to reach"], ["chose", "What was chosen"], ["answer", "The answer"], ["findings", "What came out"], ["rationale", "Why"], ["if_undone", "If it is undone"],
  ["alternatives", "What else was looked at"], ["value", "Value"], ["spec", "Details"], ["evidence", "What it rests on"], ["context_setter", "What it is about"], ["source", "Where it comes from"]];
/* The engine's bookkeeping, and what is shown elsewhere. */
const NOT_TEXT = new Set(["name", "title", "status", "provenance", "distinct_from", "no_relation_note", "subject", "graph_id", "gap_id", "prompt_id", "target_id", "target_type", "content_ref", "source_fragment_id"]);
const BOOKKEEPING = /checksum|hash|^mirror|_id$/, AN_ID = /^([0-9a-z]+:)?[a-z]+:\S+$/;
const asText = (v) => (Array.isArray(v) ? v : [v]).filter((x) => x !== "" && x != null && !(typeof x === "string" && AN_ID.test(x))).map((x) => (x === true ? "yes" : x === false ? "no" : typeof x === "object" ? JSON.stringify(x) : String(x))).join(", ");
/* What a person said of undoing a decision, which the engine keeps as a JSON text. */
function undoneInWords(text) {
  let is; try { is = JSON.parse(text); } catch { return text; }
  if (is?.rather_not_say) return "They would rather not say.";
  return [is?.undoing_costs && `Undoing it would cost: ${is.undoing_costs}`, is?.capped === true ? "There is a limit to that cost." : is?.capped === false ? "That cost could keep growing." : "", is?.if_right && `If it is right: ${is.if_right}`].filter(Boolean).join("\n") || text;
}
/* { says, texts: [[heading, text]], others: [[heading, text]] } */
export function textsOf({ kind, name, props }) {
  const found = TEXTS.map(([key, heading]) => [key, heading, key === "if_undone" && typeof props[key] === "string" ? undoneInWords(props[key]) : asText(props[key])]).filter(([, , t]) => t.trim() && t !== name);
  const [first, ...rest] = found, known = new Set(TEXTS.map(([k]) => k)), head = (key) => key[0].toUpperCase() + plain(key).slice(1);
  return {
    says: first?.[1] ? "" : first?.[2] ?? "",
    texts: (first?.[1] ? found : rest).map(([key, heading, t]) => [heading ?? head(key), t]),
    others: Object.entries(props).filter(([k]) => !known.has(k) && !NOT_TEXT.has(k) && !BOOKKEEPING.test(k) && !(kind === "Question" && k === "question"))
      .map(([k, v]) => [head(k), typeof v === "string" ? plainValue(asText(v)) : asText(v)]).filter(([, t]) => t.trim()),
  };
}
const plainValue = (t) => (/^[a-z]+(_[a-z]+)+$/.test(t) ? plain(t) : t);

/* What a person is to it. */
const PEOPLE = { approver: "Decided by", author: "Written by", OWNED_BY: "Looked after by", reviewer: "Reviewed by", claimant: "Claimed by" };
export const personOf = ({ as }) => PEOPLE[as] ?? plain(as.toLowerCase()).replace(/^./, (c) => c.toUpperCase());

/* A link as a sentence from this record: what it is called when it leaves here, and when it arrives here. In the order they are shown. */
const LINKS = {
  SATISFIES: ["Meets", "Met by"], ALLOCATED_TO: ["Done by", "Does"], VERIFIES: ["Tests", "Tested by"], REALIZES: ["Is the making of", "Made as"], DECOMPOSES: ["A piece of", "Split into"],
  CONTAINS: ["Has inside", "Is inside"], PROVIDES: ["Offers", "Offered by"], CONSUMES: ["Uses", "Used by"], INTERACTS_WITH: ["Deals with", "Dealt with by"], CONSTRAINS: ["Limits", "Limited by"], GOVERNED_BY: ["Governed by", "Governs"],
  DEPENDS_ON: ["Rests on", "What rests on it"], ASKS_ABOUT: ["Asks about", "Questions about it"], ANSWERS: ["Answers", "Answered by"], OBSOLETES: ["Withdraws", "Withdrawn by"], EVOLVES_INTO: ["Became", "Grew out of"], SUPERSEDES: ["Takes the place of", "Replaced by"],
  BLOCKS: ["Holds up", "Held up by"], RISKS: ["Puts at risk", "Put at risk by"], MITIGATES: ["Lowers the risk of", "Risk lowered by"], CAUSES: ["Causes", "Caused by"], TRIGGERS: ["Sets off", "Set off by"], CONTRADICTS: ["Speaks against", "Spoken against by"], VIOLATES: ["Breaks", "Broken by"],
  SCHEDULED_FOR: ["Planned for", "Planned in it"], PART_OF_FLOW: ["A step of", "Its steps"], REQUIRES_RESOURCE: ["Needs", "Needed by"], SPECIFIES: ["Lays down", "Laid down by"], DOCUMENTS: ["Describes", "Described by"], IMPLEMENTS: ["Carries out", "Carried out by"], PRODUCES: ["Gave", "Came out of"],
  INCLUDES: ["Contains", "Is in"], ABOUT_ENTITY: ["About", "Findings about it"], HAS_TEMPORAL_FACT: ["Findings about it", "About"], CONCLUDES: ["Comes to", "Follows by"], PREMISE_OF: ["Carries the step", "Carried by"], ANTICIPATES: ["Looks ahead to", "Foreseen by"], DUPLICATES: ["Says the same as", "Says the same as"],
  EQUIVALENT_TO: ["The same as", "The same as"], INVALIDATES: ["Makes out of date", "Made out of date by"], PRECEDES: ["Comes before", "Comes after"], CHANGED: ["Changed", "Changed in"], YIELDED: ["Gave", "Found in"],
};
const ORDER = Object.keys(LINKS);
/* [{ says, links }], a link being as flo2 gives it. */
export function linksInWords(links) {
  const by = new Map();
  for (const l of [...links].sort((a, b) => (ORDER.indexOf(a.type) >>> 0) - (ORDER.indexOf(b.type) >>> 0) || a.name.localeCompare(b.name))) {
    const says = LINKS[l.type]?.[l.out ? 0 : 1] ?? (l.out ? plain(l.type.toLowerCase()).replace(/^./, (c) => c.toUpperCase()) : `${plain(l.type.toLowerCase()).replace(/^./, (c) => c.toUpperCase())}, from`);
    by.set(says, [...(by.get(says) ?? []), l]);
  }
  return [...by].map(([says, of]) => ({ says, links: of }));
}
export const COVERAGE = { full: "in full", partial: "in part", planned: "promised" };

/* What a write did, as far as flo2 knows it. */
export const didWhat = ({ tool, wrote }) => (!wrote ? "linked, or named in something else" : /^set_.*status$/.test(tool) ? "status set" : tool === "replace_text" ? "words changed" : /^delete/.test(tool) ? "taken out" : "written");
const APPS = [[/^claude-user/i, "Claude"], [/^claude-code/i, "Claude Code"], [/^grok/i, "Grok"], [/^flo2/i, "the flo2 program"], [/^(openai|chatgpt)/i, "ChatGPT"], [/^node$|^python|^curl|^mozilla/i, "a program"]];
export const appOf = (app) => APPS.find(([is]) => is.test(app))?.[1] ?? app;

/* For a chat: which records are meant, and never what they say. `things`: record ids, or links { type, from, to }. */
export const referenceTo = ({ name, id }, things) => [`In my flo2 design "${name}" (https://api.flo2.io/g/${id}/mcp):`, ...things.map((t) => (typeof t === "string" ? t : `${t.type} from ${t.from} to ${t.to}`))].join("\n");
