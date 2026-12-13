# Yarn Side Mosaic — pixel art to overlay mosaic crochet patterns

A static, browser-only web app for **The Yarn Side** (Samantha Wallace's crochet pattern brand). Upload pixel art; the app detects the grid, converts it to an **overlay mosaic crochet** chart (two colors, A = background on odd rows, B on even rows), auto-fixes unworkable spots, shows chart / compare / preview views, writes row-by-row written directions, and exports a branded **PDF pattern** (cover, materials/yarn, chart, written rows, finishing, copyright & terms).

- Live (Netlify): site `frolicking-snickerdoodle-7fb9e0` — **publish directory: `site/`**
- No server, no build step. jsPDF is vendored in `site/vendor/`.

## Layout
```
site/            <- publish this folder as-is
  index.html, style.css, logo.png
  engine.js      mosaic rules, fixer, simulation, grid detection, auto-split (Node + browser)
  render.js      chart, compare and preview drawing
  written.js     written row directions ((…) xN repeats) + parser for round-trip tests
  colors.js      yarn color handling
  pdf.js         Yarn Side PDF pattern template (finishing page, border color, Ravelry link)
  app.js         UI; passes project type + border color to MosaicPDF.build
  shelf.js       Bookshelf Builder shelf rules: shelf of books -> sideways panel chart; refuses impossible shelves
  bookshelf.js   Bookshelf tab: add, move, color and remove books on up to 6 shelves, knick-knacks from My pieces, Randomize (fill empty space), live upright picture, saved on the device
  vendor/        jspdf
plans/finishing-plan.md   approved finishing plan + what is still pending
tests/           Node/Playwright test scripts
```

## Build / test

- Self-contained regression suite: `node tests/test_regressions.js` (no install or external image fixtures). Covers carried dc, custom row yarns, conservative lean-anchor/corner checks, Fix, Undo, saved pieces/Combine, stripes, PDF yarn labels, and generated-chart round trips. Set `MOSAIC_TEST_OUTPUT=/tmp/mosaic-tests` to keep the sample PDF for visual checks.
- Bookshelf shelf rules: `node tests/test_shelf.js` (no install). Builds sample shelves, checks every one with the site's own stitch checker and the Design editor, and checks that impossible shelves are refused with a reason.
- Turn sideways and knick-knacks from Design: `node tests/test_turn_sideways.js` (no install).
- Open a shelf in Design (chart, Save, real PDF): `node tests/test_open_shelf.js` (no install).
- Bookshelf PDF: `node tests/test_bookshelf_pdf.js` (no install) makes the whole-bookshelf PDF with real jsPDF, checks a section per shelf, the border, joining and size text, refusals, and that the single-design PDF text is unchanged.
- Bookshelf tab: `node tests/test_bookshelf.js` (no install) drives the tab on a stand-in page: add/edit/move/remove books, refusals, undo, save and reload, and checks every shelf against shelf.js and the stitch checker. `node tests/test_bookshelf_browser.js` is the same at phone width in Playwright (written Dec 13 2026 but not run yet: no browser was available).
- PDF submission checks: `node tests/test_pdf_export.js` runs the actual Make PDF handler with real jsPDF output, including mobile image-decode failure, missing/damaged logos, retry/cache behavior, and visible pattern errors. Uses the bundled logo and jsPDF; no install needed. `MOSAIC_TEST_OUTPUT` saves the generated PDFs for inspection.
- Serve: `cd site && python3 -m http.server 8813` and open it.
- Browser smoke test (phone width): `npm i playwright`, serve the site on port 8765, then `node tests/test_browser.js`. Draws its own test picture; covers upload → Fix → Suggest leans (tap and Add all) → Selected row tools → PDF → Combine. `MOSAIC_TEST_OUTPUT` keeps screenshots and the PDF. Render the PDF with `pdftoppm` and check it visually.
- Deploy: zip the **contents** of `site/` and drop on Netlify. **Ask Samantha before publishing changes.**

See **AGENTS.md** for rules.
