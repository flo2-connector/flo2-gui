/* What a person enters on a design's records, each form saved by its own button at once: on a capability what shows it is built or tested, with
   the question that follows a test that passed; on a decision, requirement or constraint its new words, its withdrawal, its answer; on a requirement the boxes that are to carry it; on a constraint its number; and a decision or a requirement that is new.
   What was just entered can be taken back. Who may do what, and which status follows, is flo2's to say (`may` on a record), never this page's.
   records.js puts it in the record and the list; what flo2 does with it is in docs/load-and-save.md. */
import { el, button, trouble } from "./common.js";
import { newId } from "./designs.js";
import { allocateForm } from "./allocating.js";
import { numberForm } from "./design-numbers.js";
import { HOW, resultOf, oneOf, statusInWords, wordsKeyOf } from "./record-words.js";

/* Whether a name is only the beginning of the words, as flo2 cuts one where nobody gave a name: then the words are all there is to change. */
const cutFrom = (name, words = "") => { const line = words.trim().split("\n")[0].trim().replace(/\s+/g, " "); return line === name || (name.endsWith("…") && line.startsWith(name.slice(0, -1))); };
const today = () => { const d = new Date(); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, "0")).join("-"); };
const NEW = "";
const ticked = (x) => x.type === "radio" || x.type === "checkbox";

/* `design`: its id; `flo2`: recordsInFlo2 of it; `day`: a date in words; `saved(record)`: something was entered, and this is the record as it is now;
   `redraw()`: show this part again, in the record and above the list; `gone(id)`: a record that was new is taken back; `boxes()`: the design's boxes as the list has them. */
export function entering({ design, flo2, day, saved, redraw, gone, boxes }) {
  const visit = newId("visit"), DRAFT = `flo2-entering-${design}`;
  const forms = new Map(); // the form begun on each record, by its id: it stays as it is while the person looks at another record
  const done = []; // what this visit entered, the last first: { of, at, save, said, isNew }; `at`: where its form stood
  const justPassed = new Set(), notSaid = new Set(); // capabilities whose test passed in this visit; the needs they would not say it of
  let things; // the names of what the design has as made, read once a form needs them
  let working = false;

  const send = async (act, body, at = body.id) => {
    const save = body.save, out = await flo2.enter(act, { visit, ...body });
    if (out.clash) return out;
    if (act !== "take-back" && out.said.length) done.unshift({ of: body.id ?? out.record?.id, at, save, said: out.said.join(" "), isNew: !body.id, stays: act === "number" });
    saved(out.record);
    return out;
  };

  /* ---- the two forms ---- */
  const field = (label, input) => el("label", {}, label, input);
  const area = (more) => el("textarea", { rows: 2, ...more }), dateOf = (value = today()) => el("input", { type: "date", value, max: today() });
  /* What goes with it: a file or photo from this device, or one the design has. Nothing is sent before Save. */
  function fileOf() {
    const own = el("input", { type: "file" }), had = el("select");
    let names, chosen; // `chosen`: the name one from this device got, the same when it is sent again
    const asks = el("label", { hidden: true }, "Or a file the design has", had);
    flo2.files().then((all) => { names = all; had.replaceChildren(new Option("None of them", ""), ...all.map((n) => new Option(n, n))); asks.hidden = !all.length; }, () => {});
    own.onchange = () => { chosen = undefined; if (own.files.length) had.value = ""; };
    had.onchange = () => { if (had.value) own.value = ""; };
    return {
      shown: [field("A file or photo (not needed)", own), asks],
      /* The name of what goes with it, once the design has it. A phone calls every photo by the same name, so a name that is taken gets a number:
         sent as it is, it would take the place of the other one. */
      async name() {
        const file = own.files[0];
        if (!file) return had.value || undefined;
        if (!chosen) {
          names ??= await flo2.files(); // not known is not free
          const [, stem, end] = /^(.*?)(\.[^.]*)?$/s.exec(file.name), taken = new Set(names.map((n) => n.toLowerCase()));
          chosen = file.name;
          for (let n = 2; taken.has(chosen.toLowerCase()); n++) chosen = `${stem} ${n}${end ?? ""}`;
        }
        await flo2.keepFile(file, chosen);
        return chosen;
      },
    };
  }
  /* What was made: its name, when, and more about it. A name the design has already is that thing. */
  function thingOf(asks) {
    const names = el("datalist", { id: newId("things") }), name = el("input"), on = dateOf(), words = area(), known = el("p", { className: "quiet", hidden: true, textContent: "The design has this already. It is linked, and not entered a second time." });
    name.setAttribute("list", names.id);
    const same = () => (things ?? []).find((t) => t.name.trim().toLowerCase() === name.value.trim().toLowerCase());
    const rest = el("div", {}, field("When it was made", on), field("About it (not needed)", words));
    name.oninput = () => { const is = !!same(); if (known.hidden === is) { known.hidden = !is; rest.hidden = is; } };
    (things ? Promise.resolve() : flo2.kind("Artifact").then((all) => { things = all.filter((t) => !t.withdrawn && t.name && !["planned", "in_progress"].includes(t.status)); }, () => {})).then(() => { names.replaceChildren(...(things ?? []).slice(0, 300).map((t) => new Option(t.name))); name.oninput(); });
    return { shown: [field(asks, name), names, known, rest], first: name, fields: { name, on, words }, said: () => { const is = same(); return is ? { id: is.id } : { name: name.value, on: on.value, words: words.value }; } };
  }

  /* A form: its fields, what it sends, and what it does when flo2 does not simply take it. `at`: the record it is about, or where a new one is
     typed; `file`: what goes with it; `mine(what, mark)`: puts into what is sent that it is to stand over what somebody else wrote; `theirs(now)`: that, in words;
     `as()`: the act, where what is filled in decides it; `renew(record, act, typed)`: the same form over the record as it is now, where nothing can simply stand over it. */
  function form(at, { title, act, id: of, shown, fields, first, body, was, file, mine, theirs, as, renew, label = "Save", stays, after }) {
    const message = el("div", { role: "status" }), save = button(label, () => go(), { className: "main" }), cancel = button("Cancel", close, { hidden: !!stays });
    const its = el("form", { className: "entering", oninput: () => { its.typed = true; }, onsubmit: (e) => { e.preventDefault(); go(); } }, title ? el("h3", { textContent: title }) : null, shown, message, el("div", { className: "actions" }, save, cancel));
    let id = newId("save"), sending = false, told; // `told`: what was sent and may be in the design: only the very same is sent again
    function close() { forms.delete(at); redraw(); }
    const lock = (on) => { for (const x of its.querySelectorAll("input, textarea, select")) x.disabled = on; };
    async function go(more = {}) {
      if (sending) return;
      sending = working = true; save.disabled = cancel.disabled = true; message.replaceChildren("Saving…"); lock(true);
      let out;
      try {
        told ??= { ...body(), ...((name) => (name ? { file: name } : {}))(await file?.name()) };
        if (more.mark) mine(told, more.mark);
        out = await send(as?.() ?? act, { ...told, save: id, ...(of ? { id: of } : {}) }, at);
      } catch (e) {
        /* Not known whether it is in: the fields stay shut, so that what is sent again is the same. */
        if (!e.unknown) { told = undefined; lock(false); }
        if (e.signIn) { keep(); its.typed = false; }
        save.textContent = e.unknown ? "Save again" : label;
        message.replaceChildren(...trouble(e));
        return;
      } finally { sending = working = false; save.disabled = cancel.disabled = false; }
      if (!out.clash) { after?.(told); close(); return; }
      told = undefined; id = newId("save"); lock(false);
      message.replaceChildren(el("p", { textContent: out.error }), el("p", { className: "said", textContent: theirs(out.clash.now) }),
        renew ? el("div", { className: "actions" }, button("Go on from there", () => again(message))) : el("div", { className: "actions" }, button("Mine stands", () => go({ mark: out.clash.mark })), button("Theirs stands", () => { close(); flo2.record(of).then(saved, () => {}); })));
    }
    async function again(message) {
      try {
        const now = await flo2.record(of), mine = fields.state.value;
        forms.delete(at); saved(now);
        if (now.may?.includes(act)) renew(now, act, mine);
      } catch (e) { message.replaceChildren(...trouble(e)); }
    }
    /* Somebody sent to sign in finds what they typed again; a file they picked they pick again. */
    const keep = () => sessionStorage.setItem(DRAFT, JSON.stringify({ of: at, act, was, values: Object.fromEntries(Object.entries(fields).map(([k, x]) => [k, ticked(x) ? x.checked : x.value])) }));
    const back = JSON.parse(sessionStorage.getItem(DRAFT) || "null");
    if (back?.of === at && back.act === act && back.was === was) {
      sessionStorage.removeItem(DRAFT);
      for (const [k, x] of Object.entries(fields)) if (k in back.values) { if (ticked(x)) x.checked = back.values[k]; else x.value = back.values[k]; x.dispatchEvent(new Event(x.tagName === "SELECT" ? "change" : "input")); }
    }
    its.first = first; its.fields = fields;
    forms.set(at, its);
    return its;
  }
  const start = (its) => { redraw(); its.first.focus(); its.scrollIntoView({ block: "nearest" }); };

  function built(r) {
    const thing = thingOf("What was made"), file = fileOf();
    start(form(r.id, { title: "It was built", act: "built", id: r.id, file, shown: [thing.shown, file.shown], fields: thing.fields, first: thing.first, body: () => ({ thing: thing.said() }) }));
  }
  /* `again`: the test that is done once more. */
  function tested(r, again) {
    const { made } = r.proof, thing = thingOf("Its name"), file = fileOf(), group = newId("came");
    const which = el("select", {}, made.map((m) => new Option(m.name, m.id)), new Option("Something that is not in the list", NEW)), fresh = el("div", { hidden: !!made.length }, thing.shown);
    which.onchange = () => { fresh.hidden = which.value !== NEW; };
    const did = area(), how = el("select", {}, HOW.map(([k, w]) => new Option(w, k))), on = dateOf(), out = area(), passed = el("input", { type: "radio", name: group }), failed = el("input", { type: "radio", name: group });
    const shown = [
      made.length ? field("What was tested", which) : el("p", { className: "quiet", textContent: "What was tested? Nothing is entered as built yet, so say here what it was." }), fresh,
      again ? el("p", { className: "said", textContent: again.name }) : [field("What was done", did), field("How", how)],
      field("When it was tested", on), field("What came out (not needed)", out),
      el("div", { className: "came", role: "radiogroup", ariaLabel: "What came of it" }, el("label", {}, passed, "It passed"), el("label", {}, failed, "It failed")), file.shown,
    ];
    start(form(r.id, {
      id: r.id, file, mine: (what, mark) => { what.test.mark = mark; }, theirs: (now) => `Theirs: ${resultOf(now, day)}`, after: (what) => { if (what.passed) justPassed.add(r.id); },
      title: again ? "The same test, done again" : "It was tested", act: "tested", was: again?.id, shown, first: made.length ? which : thing.first,
      fields: { which, did, how, on, out, passed, failed, name: thing.fields.name, made: thing.fields.on, words: thing.fields.words },
      body: () => ({ thing: which.value === NEW ? thing.said() : { id: which.value }, test: again ? { id: again.id, mark: again.mark } : { did: did.value, how: how.value }, on: on.value, out: out.value, ...(passed.checked || failed.checked ? { passed: passed.checked } : {}) }),
    }));
  }

  /* ---- words: decided, asked for, answered ---- */
  const why = (label) => area({ ariaLabel: label }), clash = { mine: (what, mark) => { what.mark = mark; }, theirs: (now) => ["It says now:", now.name && !cutFrom(now.name, now.words) ? now.name : "", now.words, now.status ? `(${statusInWords(now.status)})` : ""].filter(Boolean).join("\n") };
  const MOST_RESTING = 8;
  /* What rests on it, said before it is changed or withdrawn. */
  const resting = (r) => (r.rests?.length ? [el("p", { textContent: "These rest on it. They stay as they are, and the next chat goes through them with you:" }),
    el("ul", { className: "said-so" }, r.rests.slice(0, MOST_RESTING).map((x) => el("li", { textContent: `${x.name} (${oneOf(x.kind).toLowerCase()})` })), r.rests.length > MOST_RESTING ? el("li", { textContent: `and ${r.rests.length - MOST_RESTING} more` }) : null)] : []);
  /* What undoing it would cost, asked before a decision much rests on is replaced or withdrawn. When that is so is flo2's to say (`asks_undoing`: how many
     things rest on it), and so is whether enough was said. Never answered for them: not saying is theirs to tick. */
  function undoing(r, done, itself, that) {
    if (!r.asks_undoing) return { shown: [], fields: {}, said: () => ({}) };
    const costs = area(), limit = el("select", {}, new Option("I have not said", ""), new Option("Yes, it can only cost so much", "yes"), new Option("No, it could keep growing", "no")), right = area(), unsaid = el("input", { type: "checkbox" });
    const asks = el("div", {}, field(`If ${itself} turns out wrong, what would undoing ${that} cost?`, costs), field("Is there a limit to that cost? (not needed)", limit), field("If it is right, how far does it go? (not needed)", right));
    unsaid.oninput = () => { asks.hidden = unsaid.checked; };
    return {
      shown: [el("p", { textContent: `${r.asks_undoing} things rest on this decision. So before it is ${done}, you are asked what it would take to go back. What you say is kept in your words.` }), asks, el("label", { className: "tick" }, unsaid, "I would rather not say")],
      fields: { costs, limit, right, unsaid },
      said: () => ({ if_undone: unsaid.checked ? { rather_not_say: true } : { undoing_costs: costs.value, if_right: right.value, ...(limit.value ? { capped: limit.value === "yes" } : {}) } }),
    };
  }
  const on = (r, more) => ({ id: r.id, ...clash, ...more });
  const FORMS = {
    change(r) {
      const says = r.props[wordsKeyOf(r.kind)] ?? "", own = !!r.name && !cutFrom(r.name, says);
      const name = el("input", { value: r.name }), what = area({ value: says, rows: 5 }), reason = why("Why it is changed");
      return on(r, { title: "Change it", first: what, fields: { ...(own ? { name } : {}), what, reason }, shown: [resting(r), own ? field("Its name", name) : null, field("What it says", what), field("Why it is changed", reason), el("p", { className: "quiet", textContent: "What it said before stays in its history." })],
        body: () => ({ mark: r.mark, words: what.value, why: reason.value, ...(own ? { name: name.value } : {}) }) });
    },
    withdraw(r) {
      const reason = why("Why it is withdrawn"), undone = undoing(r, "withdrawn", "withdrawing it", "that");
      return on(r, { title: "Withdraw it", label: "Withdraw", first: reason, fields: { reason, ...undone.fields }, shown: [resting(r), field("Why it is withdrawn", reason), undone.shown, el("p", { className: "quiet", textContent: "It no longer counts, stays in the history, and can be put back here." })], body: () => ({ mark: r.mark, why: reason.value, ...undone.said() }) });
    },
    replace(r) {
      const what = area({ rows: 4 }), reason = why("Why"), undone = undoing(r, "replaced", "the new decision", "it");
      return on(r, { title: "Replace it with a new one", label: "Replace", first: what, fields: { what, reason, ...undone.fields }, shown: [resting(r), field("What is decided instead", what), field("Why", reason), undone.shown], body: () => ({ mark: r.mark, words: what.value, why: reason.value, ...undone.said() }) });
    },
    "put-back"(r) {
      const reason = why("Why");
      return on(r, { title: "Put it back", label: "Put back", first: reason, fields: { reason }, shown: [field("Why (not needed)", reason)], body: () => ({ mark: r.mark, why: reason.value }) });
    },
    accept(r) {
      const reason = why("Why");
      return on(r, { title: "Accept it", label: "Accept", first: reason, fields: { reason }, shown: [field("Why this design takes it over", reason)], body: () => ({ mark: r.mark, why: reason.value }) });
    },
    drop(r) {
      const reason = why("Why not");
      return on(r, { title: "Do not take it over", label: "Do not take it over", first: reason, fields: { reason }, shown: [resting(r), field("Why not", reason)], body: () => ({ mark: r.mark, why: reason.value }) });
    },
  };
  /* The same form over the record as it is now, with what was typed. */
  const renew = (is, act, typed) => { const f = does(is, act); f.fields.state.value = typed; f.typed = true; start(f); };
  FORMS.allocate = (r) => {
    const { theirs, ...its } = allocateForm(r, { boxes: boxes(), words: r.props.statement ?? r.name, area });
    return { id: r.id, ...its, theirs: (now) => `It says now:\n${theirs(now)}`, renew };
  };
  FORMS.number = (r) => ({ id: r.id, ...numberForm(r, { tries: flo2.tryNumbers, file: flo2.file, area }), renew });
  const DOES = { number: "Change the number", allocate: (r) => (r.carried?.boxes.length ? "Change its boxes" : "Give it to a box"), change: (r) => (r.may.includes("number") ? "Change its words" : "Change"), replace: "Replace with a new one", withdraw: "Withdraw", "put-back": "Put back", accept: "Accept", drop: "Do not take it over" };
  const doing = (r, a) => (typeof DOES[a] === "function" ? DOES[a](r) : DOES[a]), does = (r, act) => form(r.id, { act, ...FORMS[act](r) });
  /* The box for an answer stands there by itself: it is what the record waits for. */
  const answerAt = (r) => `${r.id}#answer`, anew = new Set();
  function answer(r) {
    const what = area({ rows: 3 }), decision = r.kind === "Decision";
    return form(answerAt(r), on(r, { act: "answer", label: "Save my answer", stays: true, first: what, fields: { what }, shown: [field("Your answer", what), decision ? el("p", { className: "quiet", textContent: "It is kept as your word. The next chat settles the decision with it." }) : null], body: () => ({ mark: r.mark, words: what.value }), after: () => anew.delete(r.id) }));
  }
  function answered(r) {
    if (!r.answered) return [];
    return [el("h3", { textContent: "The answer to it" }), el("p", { className: "said", textContent: r.answered.words }), el("p", { className: "quiet", textContent: `By ${r.answered.by}, ${day(`${r.answered.on}T12:00`)}. It stays open until a chat settles it with this answer.` }),
      r.may?.includes("answer") && !anew.has(r.id) ? button("Answer it anew", () => { anew.add(r.id); redraw(); forms.get(answerAt(r)).first.focus(); }) : null];
  }
  function wordsPart(r) {
    const may = Object.keys(DOES).filter((a) => r.may?.includes(a) && (a !== "allocate" || r.carried)), asks = r.may?.includes("answer") && (!r.answered || anew.has(r.id)), back = JSON.parse(sessionStorage.getItem(DRAFT) || "null");
    if (back?.of === r.id && !forms.has(r.id)) { if (may.includes(back.act)) does(r, back.act); else sessionStorage.removeItem(DRAFT); }
    const shown = [answered(r), asks ? forms.get(answerAt(r)) ?? answer(r) : null, forms.get(r.id) ?? (may.length ? el("div", { className: "actions" }, may.map((a) => button(doing(r, a), () => start(does(r, a))))) : null), justEntered((d) => d.of === r.id)].flat().filter((x) => x != null);
    return shown.length ? el("section", { id: "entering", ariaLabel: "What you can do with it" }, shown) : null;
  }
  /* A new one, typed above the list of its kind. */
  const NEW_ONES = {
    Decision: { act: "decide", label: "Add a decision", title: "A new decision", asks: "What is decided", why: "Why", says: "It counts at once, as your word." },
    Requirement: { act: "need", label: "Add a requirement", title: "A new requirement", asks: "What it must do or keep to, in your own words", why: "Why (not needed)", says: "It is kept as proposed until a chat has gone through it with you." },
  };
  function added(kind) {
    const is = NEW_ONES[kind], at = `new ${kind}`;
    if (!is) return [];
    const begin = () => { const what = area({ rows: 3 }), reason = why(is.why); return form(at, { act: is.act, title: is.title, first: what, fields: { what, reason }, shown: [field(is.asks, what), field(is.why, reason), el("p", { className: "quiet", textContent: is.says })], body: () => ({ words: what.value, why: reason.value }) }); };
    if (JSON.parse(sessionStorage.getItem(DRAFT) || "null")?.of === at && !forms.has(at)) begin();
    return [forms.get(at) ?? el("div", { className: "actions" }, button(is.label, () => start(begin()))), justEntered((d) => d.at === at)].flat();
  }

  /* ---- one press, and what came of it said beside it ---- */
  function press(label, act, body, message, more) {
    const save = newId("save");
    const b = button(label, async () => {
      if (working) return;
      working = true; b.disabled = true; message.replaceChildren("Saving…");
      try {
        const out = await send(act, { save, ...body });
        if (out.clash) message.replaceChildren(el("p", { textContent: `${out.error} The design says now: ${more.says[out.clash.now.coverage] ?? "nothing yet"}. Reload the page to go on from there.` }));
        else more.after?.();
      } catch (e) { message.replaceChildren(...trouble(e)); } finally { working = false; b.disabled = false; }
    });
    return b;
  }
  const FULLY = { full: "met in full", partial: "met in part", planned: "promised" };
  /* After a pass, of each need it serves: without an answer the design does not count the need as met. */
  function meets(r) {
    if (r.status !== "verified") return [];
    const open = r.proof.needs.filter((n) => !notSaid.has(r.id + n.id) && (!["full", "partial"].includes(n.coverage) || (justPassed.has(r.id) && n.coverage === "partial")));
    return open.map((n) => {
      const message = el("div", { role: "status" }), say = (much, label) => press(label, "meets", { id: r.id, need: n.id, was: n.coverage ?? "", much }, message, { says: FULLY, after: () => { if (much === "partial") notSaid.add(r.id + n.id); redraw(); } });
      return el("div", { className: "asks" }, el("p", {}, "Its tests passed. Does it meet this requirement?"), el("p", { className: "said", textContent: n.name }),
        el("div", { className: "actions" }, say("full", "Yes, in full"), say("partial", "Only in part"), button("Not to say", () => { notSaid.add(r.id + n.id); redraw(); })), message);
    });
  }
  function justEntered(these) {
    const its = done.filter(these);
    return its.length ? [el("h3", { textContent: "Entered just now" }), el("ul", { className: "list" }, its.map((d) => {
      const message = el("div", { role: "status" });
      return el("li", { className: "asks" }, el("p", { textContent: d.said }), d.stays ? el("p", { className: "quiet", textContent: "To go back, change the number back and say why: what is worked out from it follows." }) : press("Take back", "take-back", { save: d.save }, message, { after: () => { done.splice(done.indexOf(d), 1); if (!done.some((x) => x.of === d.of)) justPassed.delete(d.of); if (d.isNew) gone(d.of); redraw(); } }), message);
    }))] : [];
  }

  return {
    /* The part of a record where all this stands; nothing where nothing can be done with it. */
    part(r) {
      if (!r.proof) return wordsPart(r);
      const back = JSON.parse(sessionStorage.getItem(DRAFT) || "null");
      if (back?.of === r.id && !forms.has(r.id)) queueMicrotask(() => { const again = r.proof.tests.find((t) => t.id === back.was); if (back.act === "built") built(r); else if (!back.was || again) tested(r, again); else sessionStorage.removeItem(DRAFT); });
      return el("section", { id: "entering", ariaLabel: "Built and tested" }, forms.get(r.id) ?? el("div", { className: "actions" }, button("It was built", () => built(r)), button("It was tested", () => tested(r))), forms.has(r.id) ? [] : meets(r), justEntered((d) => d.of === r.id));
    },
    again: (r, test) => tested(r, test),
    /* What stands above the list of a kind: a new one is typed there. */
    added,
    /* Whether something typed is not saved yet. */
    get begun() { return [...forms.values()].some((f) => f.typed); },
    forget() { things = undefined; },
  };
}
