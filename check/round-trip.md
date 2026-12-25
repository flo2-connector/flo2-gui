# The Playwright round trip

Two checks of a commit that is to go live need more than this repository has, so GitHub does not run them. Both use Playwright.
Run them from a clean checkout of exactly that commit:

- `node check/end-to-end.mjs`: the page with flo2's real gateway, a database and both engines. Its first lines say what it needs.
- `node check/at-flo2.mjs`, once with `BROWSER=chromium` and once with `BROWSER=firefox`: the page at its real address, with flo2.io's
  real sign-in service. It changes nothing there, and nobody signs in.

When every one of them has passed, and only then, say so on the commit:

    gh api repos/flo2-connector/flo2-gui/statuses/<commit> -f state=success -f context="playwright round trip" \
      -f description="end to end with flo2 <flo2's commit>; at flo2.io in chromium and firefox"

flo2's site deploy refuses a commit without it, as it refuses one whose own checks ("playwright") did not pass on GitHub.
