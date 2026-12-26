# Where a drawing is opened from and saved to

The page opens and saves a drawing through one small object, handed to it. `page/keep-in-browser.js` is one: the drawing in this
browser. `designInFlo2` in `page/flo2.js` is another: a design in flo2. A story's structure would be a third. Making a new design in flo2 is not one of these: it happens once, on the Save button (below).

    open()                      -> { drawing, said? }, or null when there is none; `said` is a sentence for the person, if there
                                   is something to say; throws with a sentence for the person
    save(drawing, before)       -> resolves when kept; throws with a sentence for the person, and the page says it
    onChangedElsewhere(tell)    -> calls tell(drawing) when the same drawing was changed somewhere else

A drawing is plain data:

    { id, about?, top: level, saved?: { name, id }, opened?: { name, id, mayMove, notDrawn } }
    level = { boxes: [{ id, kind, name, text, x?, y?, inside?: level }], wires: [{ id, from, to, name, text, flow, offers, ends? }] }

- `about` is what the person said the whole design is for, letter for letter. It is not there when they said nothing.
- `from` and `to` are box ids of the same level. `flow` is `forward`, `back` or `both`, as the wire is drawn. `offers` is
  `from` or `to`: which end offers the interface.
- The order of `boxes` is kept and means something only to a page that says so. Chapters in an arc need it; a design does not.
- `kind`, and what may be joined to what, belong to the page's own words (`page/designs.js`). `drawing.js` passes them through.

- A box comes without `x` and `y` when nobody has placed it. The page gives it a place beside the others, without moving them; `before`
  in the next `save` still has none for it, so that place is kept with the first box a person moves.
- `opened` is there when the drawing is a design in flo2. `notDrawn` holds sentences, one for each thing the design has that boxes and
  wires cannot show. `flow` may then be `unsaid`, and `ends` says what a wire joins further inside its two boxes.

- In a new drawing, the top holds one part, the whole system, with people and outside systems around it. The system's name is the
  design's. `saved` is the design in flo2 it became; from then on it is shown and not changed.

A drawing made with the first version of the page had a name of its own and any number of parts at the top. `fromFirstFormat` in `designs.js` turns
it into the form above when it is opened; the old one is kept in the browser under `flo2-drawing-before`.

## Saving it to flo2

`page/flo2.js` sends `{ id, about?, top }` to `POST /api/drawings` with the person's flo2.io sign-in. flo2's gateway checks it and
makes the design: what each box and wire becomes is in its `drawing-table.ts`, and nowhere in this repository.

    201 { design: { name, id } }             made
    200 { design, already_saved: true }      made before, from this same drawing
    409 { error, saved_as: { name, id } }    made before, and the drawing has changed since
    400, 409, 413, 502 { error }             not made; `error` is a sentence for the person

A drawing's `id` is what stops a second design: asking again with it is always safe.

## Opening a design in flo2

The page's address with `?design=<id>` opens that design instead of the drawing in this browser. Only the places of its boxes can be
changed here; its words, boxes and wires are changed in a chat. On a phone nothing can.

    GET /api/drawings/<id>                                        200 { design: { name, id }, may_move, about?, top, not_drawn }
    POST /api/drawings/<id>/places { places: { <id>: { x, y } } } 200 { kept }     only the boxes that moved, or had no place
    GET /api/designs                                              200 { designs: [{ name, graphId, role, ... }] }
    400, 403, 404, 502, 503 { error }                             `error` is a sentence for the person

`about` comes for a design started in a chat too, where its project says what it is for. What a part, a person or a wire is in the design is
again flo2's `drawing-table.ts`. The places are kept by flo2 beside the design, so
moving a box is no change to the design.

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
