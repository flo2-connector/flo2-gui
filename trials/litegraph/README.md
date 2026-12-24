# Throwaway trial: does litegraph.js do for flo2-gui?

Not the product. It answers design question `dec:idea-which-library-draws-the-boxes-and-wires` (design
`d3f63654139968dc`), and can be deleted once that is settled.

    python3 serve.py            # http://localhost:8765/ , with flo2.io's account page policy
    python3 serve.py --strict   # the policy of flo2.io's other pages
    node check/check.mjs        # drives Chrome through the checks (needs google-chrome and node 22);
                                # or one part: policy, desktop, typing, phone, size
    bash check/all.sh           # all of those parts, side by side
    python3 check/firefox.py    # the main moves once more in Firefox (needs geckodriver)

What it looked like on 2026-12-24 is in `pictures/`.

- `drawing.js` knows only boxes, boxes inside boxes, wires and order. It is the only file that touches the library.
- `page.js` holds everything about designs: the names, what a wire may carry, the side panel, undo.
- `vendor/` is litegraph.js 0.7.14 (0555a2f), unchanged, MIT.

Nothing is saved: reloading the page starts again.
