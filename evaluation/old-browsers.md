# Oldest supported browsers: record of runs

Spec 11.1 item 9: the built app is loaded, and a card played, in Chromium 100 and WebKit 15.4. Those engines
exist only in release 1.19.2 of Playwright, which lives in `old-browsers/`, apart from the rest of the project.

To run it: build the app (`npm run build`), then in `old-browsers/` run `npm ci` and `node smoke.mjs ../dist`.
The last line it prints is the result. On Windows, run `npm ci` with `PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1` (the browser
download it starts fails without a word under Node 26), unpack the two browser archives by hand into a folder, and
point `PLAYWRIGHT_BROWSERS_PATH` at that folder when running `node smoke.mjs` (plan 4, Task 10, Step 3 gives the steps). On GitHub the workflow "Oldest supported browsers" does the same inside
the container image of that release.

Add one row for every run, newest last. If the browsers cannot be obtained, add a row that says so and why:
the spec allows this part to be skipped as long as that is recorded here.

The Chromium 100 of that release is an early build of 100. It lacks one method that released Chrome 100 has
(`AbortSignal.prototype.throwIfAborted`), which is one of the five features the "too old" gate tests. So in
that engine the script first sees the "too old" line, as it should, then supplies the method and goes on.

| Date | Where it ran | Engines | Result |
|---|---|---|---|
| 2026-12-08 | Windows 11, Node 26 | Not obtained yet | Not run yet: downloading the two browsers waits on the owner's OK. The GitHub workflow "Oldest supported browsers" runs it inside the container image of release 1.19.2 |
