/* What shows that a capability is built or tested, entered on its record: two forms, each saved by its own button at once, the question that
   follows a test that passed, and what was just entered, to take back. Which status follows is flo2's to work out, never this page's.
   records.js puts it in the record; what flo2 does with it is in docs/load-and-save.md. */
import { el, button, trouble } from "./common.js";
import { newId } from "./designs.js";
import { HOW, resultOf } from "./record-words.js";

const today = () => { const d = new Date(); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, "0")).join("-"); };
const NEW = "";

/* `design`: its id; `flo2`: recordsInFlo2 of it; `day`: a date in words; `saved(record)`: something was entered, and this is the record as it is now;
   `redraw()`: show this part again. */
export function entering({ design, flo2, day, saved, redraw }) {
  const visit = newId("visit"), DRAFT = `flo2-entering-${design}`;
  const forms = new Map(); // the form begun on each record: it stays as it is while the person looks at another record
  const done = []; // what this visit entered, the last first: { of, save, said, trouble }
  const justPassed = new Set(), notSaid = new Set(); // capabilities whose test passed in this visit; the needs they would not say it of
  let things; // the names of what the design has as made, read once a form needs them
  let working = false;

  const send = async (act, body) => {
    const save = body.save, out = await flo2.enter(act, { visit, ...body });
    if (out.clash) return out;
    if (act !== "take-back" && out.said.length) done.unshift({ of: body.id, save, said: out.said.join(" ") });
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

  /* A form: its fields, what it sends, and what it does when flo2 does not simply take it. */
  function form(r, { title, act, shown, fields, first, body, was }) {
    const message = el("div", { role: "status" }), save = button("Save", go, { className: "main" }), cancel = button("Cancel", close);
    const its = el("form", { className: "entering", oninput: () => { its.typed = true; }, onsubmit: (e) => { e.preventDefault(); go(); } }, el("h3", { textContent: title }), shown, message, el("div", { className: "actions" }, save, cancel));
    let id = newId("save"), sending = false, told; // `told`: what was sent and may be in the design: only the very same is sent again
    function close() { forms.delete(r.id); redraw(); }
    const lock = (on) => { for (const x of its.querySelectorAll("input, textarea, select")) x.disabled = on; };
    async function go(more = {}) {
      if (sending) return;
      sending = working = true; save.disabled = cancel.disabled = true; message.replaceChildren("Saving…"); lock(true);
      let out;
      try {
        told ??= { ...body(), ...((file) => (file ? { file } : {}))(await its.file.name()) };
        if (more.mark) told.test.mark = more.mark;
        out = await send(act, { ...told, save: id, id: r.id });
      } catch (e) {
        /* Not known whether it is in: the fields stay shut, so that what is sent again is the same. */
        if (!e.unknown) { told = undefined; lock(false); }
        if (e.signIn) { keep(); its.typed = false; }
        save.textContent = e.unknown ? "Save again" : "Save";
        message.replaceChildren(...trouble(e));
        return;
      } finally { sending = working = false; save.disabled = cancel.disabled = false; }
      if (!out.clash) { if (act === "tested" && told.passed) justPassed.add(r.id); close(); return; }
      told = undefined; id = newId("save"); lock(false);
      message.replaceChildren(el("p", { textContent: out.error }), el("p", { className: "said", textContent: `Theirs: ${resultOf({ ...out.clash.now }, day)}` }),
        el("div", { className: "actions" }, button("Mine stands", () => go({ mark: out.clash.mark })), button("Theirs stands", () => { close(); flo2.record(r.id).then(saved, () => {}); })));
    }
    /* Somebody sent to sign in finds what they typed again; a file they picked they pick again. */
    const keep = () => sessionStorage.setItem(DRAFT, JSON.stringify({ of: r.id, act, was, values: Object.fromEntries(Object.entries(fields).map(([k, x]) => [k, x.type === "radio" ? x.checked : x.value])) }));
    const back = JSON.parse(sessionStorage.getItem(DRAFT) || "null");
    if (back?.of === r.id && back.act === act && back.was === was) {
      sessionStorage.removeItem(DRAFT);
      for (const [k, x] of Object.entries(fields)) if (k in back.values) { if (x.type === "radio") x.checked = back.values[k]; else x.value = back.values[k]; x.dispatchEvent(new Event(x.tagName === "SELECT" ? "change" : "input")); }
    }
    its.first = first;
    forms.set(r.id, its);
    return its;
  }
  const start = (its, file) => { its.file = file; redraw(); its.first.focus(); its.scrollIntoView({ block: "nearest" }); };

  function built(r) {
    const thing = thingOf("What was made"), file = fileOf();
    start(form(r, { title: "It was built", act: "built", shown: [thing.shown, file.shown], fields: thing.fields, first: thing.first, body: () => ({ thing: thing.said() }) }), file);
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
    start(form(r, {
      title: again ? "The same test, done again" : "It was tested", act: "tested", was: again?.id, shown, first: made.length ? which : thing.first,
      fields: { which, did, how, on, out, passed, failed, name: thing.fields.name, made: thing.fields.on, words: thing.fields.words },
      body: () => ({ thing: which.value === NEW ? thing.said() : { id: which.value }, test: again ? { id: again.id, mark: again.mark } : { did: did.value, how: how.value }, on: on.value, out: out.value, ...(passed.checked || failed.checked ? { passed: passed.checked } : {}) }),
    }), file);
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
  function justEntered(r) {
    const its = done.filter((d) => d.of === r.id);
    return its.length ? [el("h3", { textContent: "Entered just now" }), el("ul", { className: "list" }, its.map((d) => {
      const message = el("div", { role: "status" });
      return el("li", { className: "asks" }, el("p", { textContent: d.said }), press("Take back", "take-back", { save: d.save }, message, { after: () => { done.splice(done.indexOf(d), 1); if (!done.some((x) => x.of === r.id)) justPassed.delete(r.id); redraw(); } }), message);
    }))] : [];
  }

  return {
    /* The part of a capability's record where all this stands. */
    part(r) {
      const back = JSON.parse(sessionStorage.getItem(DRAFT) || "null");
      if (back?.of === r.id && !forms.has(r.id)) queueMicrotask(() => { const again = r.proof.tests.find((t) => t.id === back.was); if (back.act === "built") built(r); else if (!back.was || again) tested(r, again); else sessionStorage.removeItem(DRAFT); });
      return el("section", { id: "entering", ariaLabel: "Built and tested" }, forms.get(r.id) ?? el("div", { className: "actions" }, button("It was built", () => built(r)), button("It was tested", () => tested(r))), forms.has(r.id) ? [] : meets(r), justEntered(r));
    },
    again: (r, test) => tested(r, test),
    /* Whether something typed is not saved yet. */
    get begun() { return [...forms.values()].some((f) => f.typed); },
    forget() { things = undefined; },
  };
}
