# Where a drawing is opened from and saved to

The page opens and saves a drawing through one small object, handed to it. `page/keep-in-browser.js` is one: the drawing in this
browser. `designInFlo2` in `page/flo2.js` is another: a design in flo2. `hubInFlo2` there has `open()` and nothing else: a hub is only looked at. A story is not one: it is handed over whole, to look at or to change ("A story to look at" and "A story to change", below). Making a new design in flo2 is not one of these: it happens once, on the Save button (below).

    open()                      -> { drawing, said? }, or null when there is none; `said` is a sentence for the person, if there
                                   is something to say; throws with a sentence for the person
    save(drawing, before)       -> resolves when kept; throws with a sentence for the person, and the page says it
    onChangedElsewhere(tell)    -> calls tell(drawing) when the same drawing was changed somewhere else

A drawing is plain data:

    { id, about?, needs?: [text], top: level, saved?: { name, id }, opened?: { name, id, mayChange, notDrawn, takenOut, waiting, partsElsewhere }, back?: [id, ...] }
    level = { boxes: [{ id, kind, name, text, x?, y?, designs?, inside?: level }], wires: [{ id, from, to, name, text, flow, offers, ends? }] }

- `about` is what the person said the whole design is for, letter for letter. It is not there when they said nothing.
- `needs`, in a new drawing, are the requirements the person typed beside it or in place of it (`page/needs.js`), one text each. An empty one means nothing.
- `from` and `to` are box ids of the same level. `flow` is `forward`, `back` or `both`, as the wire is drawn. `offers` is
  `from` or `to`: which end offers the interface.
- The order of `boxes` is kept and means something only to a page that says so. Chapters in an arc need it; a design does not.
- `kind`, and what may be joined to what, belong to the page's own words (`page/designs.js`). `drawing.js` passes them through.

- A box comes without `x` and `y` when nobody has placed it. The page gives it a place beside the others, without moving them; `before`
  in the next `save` still has none for it, so that place is kept with the first box a person moves.
- `opened` is there when the drawing is a design in flo2. `notDrawn` holds sentences, one for each thing the design has that boxes and
  wires cannot show; `takenOut` what was taken out on this page and can come back; `waiting` that a chat has not yet taken up what was
  changed here. `flow` may then be `unsaid`, and `ends` says what a wire joins further inside its two boxes. Each text also stands on
  its own there: a part has `designs: [{ id, name, may_open, hub? }]` where it is told in a design of its own, and `partsElsewhere` lists
  in the same form the designs recorded as parts that no box holds. A part has `purpose` and `does: [{ id, name?, words }]`, a wire `about` and `details`; `text` is all of it in one.
- `back` is what the person wants put back with the next save.

- `shape`, on a part of a new drawing, is what a person built up for it in the Shapes view (below).
- In a new drawing, the top holds one part, the whole system, with people and outside systems around it. The system's name is the
  design's. `saved` is the design in flo2 it became; from then on it is shown and not changed.

A drawing made with the first version of the page had a name of its own and any number of parts at the top. `fromFirstFormat` in `designs.js` turns
it into the form above when it is opened; the old one is kept in the browser under `flo2-drawing-before`.

## A story to look at

`page/story-view.js` shows a story and knows nothing of where it comes from. A site that keeps stories copies `story-view.js`,
`stories.js`, `drawing.js`, `elements.js` and `vendor/litegraph.core-0.7.14.js` with its licence at a named commit, puts litegraph on its page
first, and calls `showStory(story, places)`. The file's first lines say what `places` holds: the elements, and the site's own colours and word for a
chapter. None of these files asks anything of any address.

    { name, about?, said?, events: [event], chapters: [chapter] }
    event   = { id, name, when?, what?, loose?, elsewhere?, read? }        in the order they happened, whoever tells them and whenever
    chapter = { id, name, arc?: { id, name }, read?, tells: [{ event, planned?, mark?, words? }] }     in the order they are told

- `about` is the story's own words, `said` a sentence of the site's.
- `loose` is an event with no place in time: it stands last, and no wire of it goes back. `elsewhere` is how many times it is told in no chapter.
- `tells` is in the order the chapter tells them, each event once. `planned` is one it is to tell and has not told: its wire is dashed.
  `mark` is what telling it here does for the reveal, in a word, and `words` what of it is told here.
- `read` is where the words themselves are: [{ name, href }].

## A story to change

`page/story-changing.js` lets a person change a story on that same picture: its chapters moved, renamed, added and taken out, its events added,
renamed, put in time and taken out, and what each chapter is to tell. Nothing told is ever changed. flo2.io does not use it; a site that keeps
stories copies it and `story-changes.js` with the others, and calls `changeStory(story, places)`. `places` holds what `showStory` takes, and:

- `tools`, the element its buttons stand in; `rule`, a sentence said beside every name, if the site has one; `done()`, what "Stop changing" does.
- `place`, where the story is kept: `{ read(), save(sent), draft: { read(), write(draft) } }`.

The story is the one above, with what a change needs to know:

    { ..., arcs: [{ id, name }], periods: [{ id, name }], order }        every arc and period in its order; `order`: a mark
    event   = { ..., seen, whenTold? }                                   `whenTold`: what was told says when it happened, so it is not put elsewhere
    chapter = { ..., arc: { id, name }, seen, list: [{ event, words?, mark? }] }     its whole list in its own order; `tells` holds what is told first

`seen` and `order` are marks: any text that is the same as long as the event (its name and time), the chapter (its name and list), or the arcs with
their chapters read the same. An event's `when` is the name of one of `periods` where it is in one.

    save({ once, changes, seen: { chapters: { id: mark }, events: { id: mark }, order? } })
      { saved: true, made: { word: id }, said? }                 all of it is made; `made`: the ids given to what was new; `said`: sentences for the person
      { saved: false, behind: true }                             something in `seen` reads otherwise by now; nothing is made
      { saved: false, problems: [{ change, words }], alike? }    refused; nothing is made; `change` is the number of the one it is about, or -1
      throws { message, unknown?, act?: { words, does() } }      a sentence for the person; `unknown`: it may have been made; `act`: a button beside it

- **A save is made whole or not at all, and once by its word `once`**, however often it is sent and whatever is in it. While it is not known whether
  one arrived, the page does nothing but send that very save again.
- **Where somebody else changed something meanwhile the page reads the story again** and puts the person's changes onto it. Only where both changed the
  same name, time or list, or the order, is it asked which stands; the person then presses Save again.
- `alike` is `[{ change, name, events: [{ id, name }] }]`: a new name is like one the story has. The person says which it is; "another" is sent as `new: true`.
- `draft` keeps what is not saved, as the page gives it, for one person and one story. `write(null)` forgets it.

The changes are made in the order they are given, the lists once all the others are made. Something new is spoken of by the word it was given in `as`:

    { do: "add_chapter", as, arc, after, name }        `after`: the chapter it stands after in that arc, or "first"
    { do: "move_chapter", chapter, arc, after }        { do: "rename_chapter", chapter, name }        { do: "remove_chapter", chapter }
    { do: "list_events", chapter, events: [{ event, words?, mark? }] }        the whole list, in place of the one it had
    { do: "add_event", as, name, period?, new? }       { do: "rename_event", event, name, new? }
    { do: "place_event", event, period? }              { do: "remove_event", event }        with no `period`, it has no time

`check/story-site.mjs` is such a site in small, by its own code; `check/story-changes.mjs` holds the page's changes against it over thousands of random stories.

## Saving it to flo2

`page/flo2.js` sends `{ id, about?, needs?, top }` to `POST /api/drawings` with the person's flo2.io sign-in. flo2's gateway checks it and
makes the design: what each box and wire becomes is in its `drawing-table.ts`, and nowhere in this repository. Each of `needs` becomes a proposed requirement.

    201 { design: { name, id } }             made
    200 { design, already_saved: true }      made before, from this same drawing
    409 { error, saved_as: { name, id } }    made before, and the drawing has changed since
    400, 409, 413, 502 { error }             not made; `error` is a sentence for the person

A drawing's `id` is what stops a second design: asking again with it is always safe.

## Parts built up from simple shapes

A new drawing has a third view, Shapes, where a person builds a part from boxes, cylinders and holes with the mouse (`page/making.js`, with the
handles in `page/hands.js`). A part made there is a box of the drawing like any other, with its shape as plain pieces, in the order they were made:

    shape = { pieces: [{ id, kind: "box" | "round", does: "join" | "cut", name, along?: 0 | 1 | 2, at: [x, y, z], size: [x, y, z] }] }

- All in millimetres: x to the right, y to the back, z up. `at` is the lowest corner of the room a piece takes up, `size` how far it goes from there.
  A round piece lies `along` x, y or z, and the two sizes across it are the same.
- The first piece is always joined. At most 100 pieces. `page/solids.js` holds what can be done with them, and draws nothing.
- **The page sends the pieces and never a file.** flo2 checks them (its `drawn-shapes.ts`) and writes one `<part>.steps.json` for each part, with a name for
  every size, tied to the part. From then on it is a shape like any other: its numbers are changed as below, on the page or by a chat.
- All or nothing: when a file can't be written, no design is made.
- **The pieces of a shape that is saved are not moved on the page**, only its numbers changed. A piece cannot be turned at an angle. On a phone there is no such view.

## Opening a design in flo2

The page's address with `?design=<id>` opens that design instead of the drawing in this browser. On a phone, and by someone it is shared
with to view, it is only looked at.

    GET /api/drawings/<id>                                        200 { design: { name, id }, may_move, about?, top, not_drawn, parts_elsewhere, taken_out, waiting_for_a_chat }
    POST /api/drawings/<id>/places { places: { <id>: { x, y } } } 200 { kept }     only the boxes that moved, or had no place
    GET /api/designs                                              200 { designs: [{ name, graphId, role, ... }] }
    400, 403, 404, 502, 503 { error }                             `error` is a sentence for the person

`about` comes for a design started in a chat too, where its project says what it is for. What a part, a person or a wire is in the design is
again flo2's `drawing-table.ts`. The places are kept by flo2 beside the design, so
moving a box is no change to the design.

## The shapes of its parts

A shape is a file of the design that can be seen and turned: a `.glb`, `.stl`, `.3mf` or `.steps.json`. The page asks for them once the drawing is there. A box
lists its own, the top lists all, and one that is opened stands in the drawing's place, under `&shape=<file name>` in the address.

    GET /api/design-records/<id>/shapes     200 { shapes: [{ file, bytes, modified, boxes: [{ id, name }] }] }
    GET /api/files/<id>/<name>/link         200 { link }          an address the file itself comes from, for 15 minutes

- `boxes` are the parts it was made for: its record in the design was made for the part itself, or for something the part does. With none,
  the page lists it apart and says that a chat can tell whose shape it is.
- A flo2 that does not know the first address yet answers 404, and the page shows no shapes.
- `page/shape.js` reads the file and shows it, and knows nothing of designs. It is fetched, with the library in `page/vendor/`, when the first
  shape is opened. Its pieces have the names the file gives them. A `.glb` counts in metres, a `.3mf` says its units, an `.stl` says none.

## A shape's named numbers

A `.steps.json` keeps a shape as named steps with named numbers, in SolidCraft's text format (`solidcraft/107`). A chat writes the first one. The
page works the shape out, lists its numbers, and a person types another: the shape follows, and is saved with a reason.

    POST /api/design-records/<id>/numbers
      { visit, save, file, saw, why, numbers: [{ name, was, now }] }
        200 { said }            the number is changed in the file, and the design says from what to what, why, and by whom
        409 { error, clash }    the file is not the version `saw` (a sha256) any more, and nothing is written

- **flo2 changes the number, in the file's own text, and nothing else in it.** The page never sends a file. After a save, or when somebody else
  changed it meanwhile, the page reads the file again; what was typed stays until it is saved.
- **`now` is a plain size with its unit**, `"72.5 mm"`. A number worked out from others is told and can't be typed over.
- **A number may be the design's own**, such as its wingspan. Changed here, only the shape moves, and flo2 says so; changed on its record (below), the
  shape and the calculations follow.
- **A reason is asked for, and no calculation.** The next chat is told that no calculation holds the new number, and which hold the old one.
- **A file with a step the page has not learned is told of and not changed here.** `page/steps.js` knows boxes and cylinders, and a loft
  between two outlines of the same form (a wing), joined and cut. It counts a step as known only when every word of it is.
- `page/shape-engine.js` works the shape out, in a worker that `page/ask-engine.js` starts, with the library in `page/vendor/` that joins and cuts (Manifold, WebAssembly). It is
  fetched when the first such file is opened. The page's rules do not let that library run, so flo2.io serves this one file with rules of its own
  (flo2's `ops/Caddyfile`), and `serve.py` does the same here.

## A design's records

`&view=records` beside `design` is the other view of the same design: its records by kind (`page/records.js`). `&record=<id>` is the
one that is open; in the drawing's address it names the thing to pick once the drawing is there.

    GET /api/design-records/<id>                    200 { design: { name, id }, may_change, rows, more: [{ kind, count }], waiting: [{ id, kind, name, why }] }
    GET /api/design-records/<id>/kind?kind=<kind>   200 { rows }          a kind that `more` counts
    GET /api/design-records/<id>/find?words=<words> 200 { ids }           those that say all the words, in any of their texts
    GET /api/design-records/<id>/record?id=<id>     200 { record: { id, kind, name, status?, withdrawn?, props, people, links, links_in_all, proof?, may?, mark?, rests?, answered?, carried?, carries?, asks_undoing? } }
    GET /api/design-records/<id>/history?id=<id>    200 { since, touches: [{ at, by, app?, tool, wrote }], touches_in_all }
    400, 403, 404, 502, 503 { error }               `error` is a sentence for the person

- A row is `{ id, kind, name, status?, withdrawn?, idea?, touched?: { at, by }, boxes?: [{ id, name, direct? }], pieces?, carries?, inside_carries?, in?, failed? }`. `boxes` are the parts that carry it;
  `direct` where it was given to the part itself and no capability is named yet. `pieces` is how many a requirement is split into. On a component
  `carries` counts its requirements, `inside_carries` says that something inside it has one, and `in` names what it is in.
- `why` is `question`, `decision` or `received`: a question put to this person, a decision that names them, a need another design sent.
- A link is `{ type, out, id, kind, name, coverage?, note? }`; `out` says it goes from this record. The sentences for them are in `page/record-words.js`.
- The history is flo2's log of writes, which begins on `since`. It says that a write named the record and whether it wrote it, never what it changed.
- `proof`, on a capability, is what stands behind its status: `{ made: [{ id, name, on? }], tests: [{ id, name, status, on?, out?, mark }], needs: [{ id, name, coverage? }] }`,
  the newest first. `mark` is another one when the test has another result.
- `may` holds what this person may do to the record, of the acts below. It is not there when that is nothing. `mark` is of the record as it was
  read, and goes back with the act. `rests` is `[{ id, kind, name }]`, what rests on it.
  `asks_undoing`, on a decision, is how many things rest on it, where that is so many that whoever replaces or withdraws it is first asked what undoing that
  would cost. `answered` is `{ words, by, on }`, the answer to an open
  decision that no chat has taken up yet.
- `carried`, on a requirement, is `{ mark, boxes: [{ id, name, through: [{ id, name, made, tests, also }] }], pieces: [{ id, name, boxes }] }`: `through` are the
  capabilities of that box that meet it, none where it was given to the box itself, each with the names of what was made for it, of its tests, and of
  the other requirements it meets. `carries`, on a component, is `[{ id, name, through: [name] }]`.

### What was built and tested

Entered on a capability's record (`page/entering.js`), each at once by its own button. Which status follows is flo2's to work out.

    POST /api/design-records/<id>/built      { visit, save, id, thing, file? }
    POST /api/design-records/<id>/tested     { visit, save, id, thing, test, on, out?, passed, file? }
    POST /api/design-records/<id>/meets      { visit, save, id, need, was, much: "full" | "partial" }
    POST /api/design-records/<id>/take-back  { visit, save }          `save`: the one that is taken back
      200 { said: [sentence], record? }       it is in the design; `record` is the capability as it is now
      409 { error, clash: { what: "result" | "meets", name, now, mark } }     somebody entered another one meanwhile; nothing is written
      400, 403, 404, 413 { error }            refused, and nothing written
      502, 503 { error }, or no answer        it is not known how much is written

- `thing` is what was made: `{ id }` of one the design has, or `{ name, on, words? }`. `test` is `{ id, mark }` for one done again, or `{ did, how }`.
- What was sent and may be in the design is sent again exactly as it was, under the same `save`, and the fields stay shut until then: flo2 finishes
  it and enters nothing twice.
- A test done again gets a new result over the one that `mark` was read with. "Mine stands" sends the clash's `mark`.
- `visit` is one opening of the page: all of it is one entry in the design's history and one note for the next chat, as for the drawing.
- A file goes to the design first, by `PUT /api/files/<id>/<name>`, under a name that is free there, and then by that name in `file`.
- Something typed and not saved stays while another record is looked at, and is kept in the tab when the person is sent to sign in.

### What is decided, asked for and answered

In the same file, on the record itself, and for a new one above the list. `take-back`, `visit`, `save`, the answers and what is done with them are as above.

    POST /api/design-records/<id>/decide     { visit, save, words, why }                  a decision, which counts at once
    POST /api/design-records/<id>/need       { visit, save, words, why }                  a requirement, proposed; `why` may be empty
    POST /api/design-records/<id>/change     { visit, save, id, mark, words, name?, why }  a decision, a requirement or a constraint
    POST /api/design-records/<id>/withdraw   { visit, save, id, mark, why, if_undone? }
    POST /api/design-records/<id>/put-back   { visit, save, id, mark, why }               one that was withdrawn here; `why` may be empty
    POST /api/design-records/<id>/replace    { visit, save, id, mark, words, why, if_undone? }   a decision, by a new one
    POST /api/design-records/<id>/answer     { visit, save, id, mark, words }             a question, or an open decision, which stays open for the next chat
    POST /api/design-records/<id>/accept     { visit, save, id, mark, why }               a requirement that another design sent
    POST /api/design-records/<id>/drop       { visit, save, id, mark, why }
      409 { error, clash: { what: "record", name, now: { name, words, status }, mark } }   the record was changed meanwhile; nothing is written

- `if_undone` goes along where the record says `asks_undoing`: `{ undoing_costs, capped?, if_right }`, what undoing it would cost, whether there is a
  limit to that and how far it goes if it is right, or `{ rather_not_say: true }`, only when the person ticked that. With nothing said flo2 answers 400
  and writes nothing. It is kept on the new decision, or on the withdrawal.
- A record whose name is only the beginning of its words is changed by its words alone. `name` is sent when it has one of its own.
- After a take-back there may be no `record`: what was new is gone, and the page shows none.

### A number of the design

A constraint that holds a number has it as `limit` and `unit` in its `props`. Where a calculation works it out, `limit_source` names that, and `may` has no
`number`: it follows. The form is in `page/design-numbers.js`; `entering.js` keeps and saves it like the others.

    POST /api/design-records/<id>/try-number { numbers: [{ id, was, now }] }                 nothing is saved
      200 { tried: { mark, numbers, beside, taken_by, no_longer, holds_now, calculations, shapes, words, says_old, made } }
    POST /api/design-records/<id>/number     { visit, save, id, numbers: [{ id, was, now }], mark, why }
      409 { error, clash: { what: "record", ... , mark } }   a number, or a calculation that takes one, is not what was shown; nothing is written

- `was` and `now` are numbers in the unit the record has. The page asks when the form opens, with nothing changed, and again half a second after each key.
- `beside` are the other numbers the same calculations take, `{ id, name, value, unit }`. Any of them can be changed in the same save.
- `calculations`: `{ id, name, moved: [{ what, was, now }], same, behind, not? }`. `not` says why one cannot be worked out again: it stays as it was.
- `shapes` are the shapes that have the number as a named number of their own: `{ id, name, file, moved: [{ name, was, now, of }], not? }`, sizes in the
  file's own words, `"4.4 m"`. They are changed in the same save; `not` says why one cannot be. Which of its numbers it is stands in the design: the
  file's record names the number of the design as an input, under the name it has in the file. How large the shape becomes the page works out itself
  (`page/measuring.js`), and says so where there is no shape with these numbers. An older flo2 sends no `shapes`.
- `no_longer` and `holds_now` are results that were true and are false, and the other way round: `{ what, calculation, name }`. Whether that is good the page
  does not say, for it cannot know: that a gust stalls the wing is not to hold, that it is light enough is.
- `words` is what the record itself comes to say where it said the old number; `says_old` is what else says it; `made` was made with it. The page changes neither.
- Saving keeps what was shown: `mark` is that of the last `tried`, and the page saves nothing it has not shown. It is not taken back but changed back, with a reason.

### Which boxes carry a requirement

The form is in `page/allocating.js`; `entering.js` keeps and saves it like the others.

    POST /api/design-records/<id>/allocate   { visit, save, id, mark, boxes: [id], behind: [{ box, to }] }
    POST /api/design-records/<id>/split      { visit, save, id, mark, boxes: [id], behind: [{ box, to }], pieces: [{ box, words }] }
      409 { error, clash: { what: "record", name, now: { name, words, status, boxes: [name] }, mark } }   it was changed or given to others meanwhile

- `boxes` are all that are to carry it, so one that is left out loses it. `mark` is the one in `carried`.
- `behind` says of each box that loses it what becomes of the capabilities there that meet it: they go along into the box `to`, with their tests and
  what was made, or, `to` being empty, stay and no longer meet this requirement. flo2 refuses a save that leaves this out. With no box ticked they stay.
- A box with no capability for it is given the requirement itself. That never counts as met: the next chat asks which capability does the work.
- A split makes a proposed requirement for each box, joined to the whole one, which stays as it is. One that is split is not split again.
- After a clash nothing can simply stand over theirs, for the boxes are others now: "Go on from there" reads it again and keeps the person's ticks.

## Opening a hub

`?hub=<the id of its own design, or its name>` opens a hub: its designs are the boxes, and nothing is changed or moved. `&in=<design>` is
the level, so a reload and the browser's Back come to the same place. In a design's address `in` names a part, and is there only while it is true.

    GET /api/hub-drawings/<hub>   200 { hub: { name, id? }, own_design?: { id, name }, top, not_drawn, not_read, cannot_open }    404, 502 { error }
    GET /api/hubs                 200 { hubs: [{ name, design?: { graphId, ... }, ... }] }

- A box is `{ id, kind: "design" | "itself" | "used", design, name, text, no_place?, unread?, hub?, inside? }`. `itself` stands inside its own
  design and opens its own drawing; `used` is one that others only use; `hub` is another hub's own design, and opens that hub.
- A wire is `{ id, from, to, uses: [{ by, of }] }`, from the design that uses to the one it uses.
- The page gives the boxes their places each time, so the same hub always looks the same, and flo2 keeps none.
- Going from one drawing to another is going to another address. The names passed on the way belong to that entry of the browser's history
  (`common.js`), and stand before the trail of what is opened.

## From files, without flo2

`?files`, and the one file `one-file.py` makes, open what a person hands over: exports of designs (`export_graph` writes them), or a page flo2-core
wrote. Both become the data flo2-core documents for its page of a hub (its `docs/interfaces/10`, "What a page holds, for a program that draws
it"), and `page/tiers.js` makes the drawing of that, with the same places and wires as `GET /api/hub-drawings` gives. A place in it is
kept after the `#` of the address. Nothing is saved: a reload forgets the files.

The list "How every design stands" (`page/standing.js`) is read from the exports, from a page flo2-core wrote with `standing` among its lists (0.4.0 or
later), or from both, joined by each design's id. From the exports, in each design: the
questions with status `asked`, and the decisions and requirements with status `proposed`, that no accepted decision has withdrawn. A proposed decision
of the kind `exploratory` that was put to nobody is an open idea, and does not wait. "Changed since" is the hub's pin (`design_export_hash`) against the
file's `content_hash`, as flo2-core's `upstream_status` has it. What a design owes is flo2-core's to work out: `designs[].standing` and
`exported_file` of its page are shown as they are, with the day and the version that counted. A count that is null, or of a design that page did not read, is a
question mark, never nought. A page with no `standing`, or of none of the designs whose exports are there, takes their place.

On what waits a person gives their word there, one thing at a time, and `page/word.js` makes a list of it that they copy or save for their agent:
nothing is written by the page. For each thing it holds the design, the id, what the record said, the person's own words, and flo2-core's calls:

| Word | Question | Decision | Requirement |
|---|---|---|---|
| their answer | `answer_question` | | |
| accept | | `set_decision_status`, `accepted` | `set_requirement_status`, `accepted` |
| set aside | | `deferred` | `deferred` |
| refuse | | `rejected` | `dropped` |

Their words go into `answer`, or `chose`; a requirement's call has no place for them, so `replace_text` puts them after its `statement`. `approver` and
`answered_by` are the id of the one person of that name (`kind` `person`) in that design; where there is none, or more than one, the list says so
in the place of an id. A list neither copied nor saved is asked about before the page is left. When newer exports are picked, a thing that no longer waits, or
whose words are others, leaves the list, and that is said.

## Changing a design in flo2

What a person changes stays in this browser until they press "Save changes". The page holds the design as flo2 has it and as the person has
it; `page/changes.js` tells the two apart, and that difference is the save.

    POST /api/drawings/<id>/changes { visit, save, add: { boxes, functions, wires }, words: [{ id, field, was, now }], take_out, put_back, confirmed? }
      200 as GET, with { made, saved }      it is in the design; `made` gives the id in the design of each thing added
      409 { error, behind, confirm }        more goes with what is taken out than the picture shows: ask, then send `confirmed`
      409 { error, clashes, made, written } something was changed elsewhere: show both and ask. `written`: the rest is in the design
      400, 403, 404, 413 { error }          refused, and nothing written
      502, 503 { error }, or no answer      it is not known how much is written

- `words` says what the page was showing (`was`), so a text somebody changed meanwhile is never written over.
- A save whose end is not known is sent again exactly as it was, under the same `save`, before anything changed since: flo2 finishes it and
  writes nothing twice. What was changed since goes in the save after it.
- `visit` is one opening of the page. What was left unsaved goes on under the visit it was made in.
- `take_out` names only what the person took out by itself. What goes with a box is flo2's to work out, and comes back with it.
- Unsaved changes are kept under `flo2-changes:<person>:<design>` in this browser, as changes and not as a picture, and are put onto the
  design as it is when it is next opened. While a save's end is not known the pictures are kept instead.

## Checked against StoryFlow's editor

Read on paper on 2026-12-24 from StoryFlow's `dagEditor.ts` (origin/main f7c08484), before this was fixed.

| What that editor does | How this holds it |
|---|---|
| Creates and deletes one node or edge at a time through the server | `save` is given the drawing and what it was `before`; a place that takes one change at a time works out the difference |
| The server gives new nodes their ids | The page makes its own ids and never changes them; such a place keeps the pairs |
| The server may refuse an edge | `save` throws with the reason and the page shows it. Taking the refused change back is not built: nothing refuses one yet |
| Edges have types (progression, reader choice, ...) | The page's own words would add a `kind` to a wire, as a box has; nothing in `drawing.js` minds |
| Undo sends the reverse change | Undo is the page's: it saves the earlier drawing, and the difference is the reverse change |
| Arcs hold chapters, which hold scenes | Boxes inside boxes |
| Chapters are reordered in a list and can move to another arc | The order of `boxes` holds it. There is no way yet to change the order, or to move a box into another one |

## What a story asks of it that a design does not

From storyconnector's design (its idea of a story editor, which names this page as the one an author or a DM will use).

- **Each reader sees only what they may read.** `open` gives a drawing already cut to its reader, so the page never holds what
  they may not see. What was left out is then missing both from `before` and from the drawing, and a place must never read it as
  deleted: that is why `save` is given both. A place that must refuse a change because of something hidden says so without saying
  what.
- **A chat's proposal waits until it is agreed; a person's own change is their word.** The page only ever saves a person's change.
- **Story time and the order of telling are two orders at once.** `boxes` holds one. The second has no place here yet.
