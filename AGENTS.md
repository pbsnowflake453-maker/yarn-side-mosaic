# AGENTS.md — rules for any AI agent editing Yarn Side Mosaic

**Ask Samantha before publishing changes.** Never deploy or add store links without her OK. Batch changes and test locally first. She often discusses ideas before building — don't build until she approves.

## Brand: The Yarn Side
- Name is always **"The Yarn Side"**; logo `site/logo.png`. PDF accent color **#125765** (teal), text #222222, grey #666666; Helvetica in the PDF.
- PDF footer: "The Yarn Side · <title> Overlay Mosaic Pattern · For personal use…". Copyright & Terms page includes the store link.
- Store links: **Ravelry only** — https://www.ravelry.com/designers/the-yarn-side (terms page + site footer). **Etsy link is pending**: do not add placeholders; leave it out until Samantha gives the URL.

## Mosaic rules (engine.js)
- Overlay mosaic, worked flat, RS rows only; row 0 = foundation chain (A). Odd rows = color A (background), even rows = color B.
- Row yarn defaults can be overridden in `d.yarn` (bottom-up, row 1 at index 0). Preserve that schedule in saved pieces, Combine, Fix options, chart/preview rendering, and PDF/written exports. The foundation chain always stays A.
- Carried C/D dc may cover the same carried letter and hex color below it, with no stacked dc. Derivation must never modify the requested picture to force a dc.
- Lean groups are conservatively supported from row 3 onward with a same-color shared anchor two chart rows below. Validate actual colors with `groupProblem` context, including carried strands and stripes. Suggest only stepped corners, not arbitrary free neighbors; never certify the whole shaped fabric from the binary grid alone. Suggest leans only shows spots (blue, dashed); nothing goes into the design until Samantha taps a spot or Add all.
- A cell showing the opposite of its row color is a mismatch and needs an X (dc worked 2 rows down) directly above. Workable only if no two vertically adjacent mismatches in a column, none in the top row, and the covering stitch actually uses the requested yarn; the fixer edits the minimum pixels to comply.
- Display preference notices separately from stitch errors: both C and D carried on one row gets a blue `2` at the row edge, never red outlines on those squares. Red cells are reserved for actual stitch errors. Preserve this distinction in the editor, preview/fabric, PNGs, and PDF charts; preference notices must not block PDF export.
- PDF chart row keys must show every yarn used in that row with color swatches and current stripe labels, including carried C/D, on both sides and on repeated rows across pages.
- Design reference thumbnails are frozen when the design starts and saved with the piece. Use the original uploaded image when available; label legacy/combined input snapshots "Starting design" and never show an unrelated later upload.
- Run `node tests/test_regressions.js` for self-contained engine, UI-handler, save/Combine, and PDF regression checks. Canvas stubs do not replace browser layout testing.
- Row tools (row yarn, stripe color, letter swap) live together in the Chart tab's **Selected row** panel and stay disabled until a row is tapped.
- Run `node tests/test_browser.js` (Playwright, site served on 8765) after UI changes.
- Run `node tests/test_pdf_export.js` after PDF submission changes. Optional logo loading/decoding must not block pattern export; keep a text brand fallback and surface actual pattern-generation failures.
- Written directions use sc / dc with repeats as (…) xN; they must round-trip through the parser (covered in test_regressions.js).
- Defaults: worsted #4, H/5 mm hook, gauge 15 sts x 15 rows = 4".

## Bookshelf Builder (shelf.js)
- Each shelf is its own panel, crocheted turned on its side: rows run along the shelf, stitches across a row run up from the shelf bottom (chart right edge). Books are bands of rows: B rows in the genre color, A rows background, 1 sc background row between books.
- Books are 5, 7 or 9 rows wide (start and end on a B row); lead, tail and gap background rows are odd. Every shelf is the same height, picked by the user (default 32). Background is picked by the user. No shelf board in the chart.
- shelf.js refuses impossible shelves with a plain reason and never changes a shelf to make it work. Run `node tests/test_shelf.js` after changes.
- Bookshelf tab (bookshelf.js): up to 6 shelves, one height and one length for all (length set by the user, default 121 rows, odd only, steps of 2; space the books don't use is background rows after the last book, via shelf.js `length`). A book that doesn't fit is refused. A change that can't be crocheted (book taller than the shelf, shelf shorter than a book) is refused with a note; nothing is changed to make it fit. Pictures show the shelf standing up (row 1 at the left). Saved in localStorage `yarnside.bookshelf.v1`. Run `node tests/test_bookshelf.js` after changes.
- Knick-knacks (batch 3): picked from My pieces, used exactly as saved (a copy is kept on the shelf). One color only (A and B letters, no C/D, no stripes, no leans, no row yarn changes). The piece must already be sideways (chart right edge = bottom); empty background edges are left off; its first and last colored rows must be B rows (even), like a book; it must pass the stitch checker on its own and fit the shelf height and free rows. Otherwise it is refused with the reason and nothing changes (shelf.js `knickFromPiece`, `knickProblem`). Built-in knick-knacks and the text plaque wait until Samantha makes them.
- Design's **Turn sideways** (Rows & columns) turns the picture a quarter turn left so its bottom is on the right edge. It refuses designs with row yarn changes or color changes partway up; leaning groups come out with a note. It never fixes anything: red squares wait for Fix. Run `node tests/test_turn_sideways.js`.
- **Randomize** only fills empty space at the end of every shelf with random books (random genre, width that fits, height 70–100% of the room); existing books and knick-knacks are untouched; one Undo. Samantha chose only this; mixing between shelves etc. only if she asks.
- **Open in Design** (batch 4): a button on each shelf sends that shelf's sideways chart to Design exactly as `shelf.js` builds it (no changes, no leans, usual A/B rows, B changes color per book), with a standing-up picture as its Starting design thumbnail. An empty shelf can't be opened; a shelf with a problem is refused with the reason. A design changed in Design is only replaced after the usual confirm (same as Combine). Saving names the piece "Shelf N". Changes in Design don't go back to the Bookshelf. Run `node tests/test_open_shelf.js`.
- **Make bookshelf PDF** (batch 5): one PDF for the whole bookshelf (`MosaicPDF.build` with `shelves`). Cover with every panel standing up in a shelf-color frame; the usual intro and how-to-read pages (Shelf 1 as the example); then per shelf a page (stitch-look picture standing up, books left to right with rows and sizes, its colors) followed by its written rows and chart, built from `shelf.js` exactly as Open in Design does; then Finishing: an envelope border on each panel in the shelf color (the existing approved border, counts for the sideways panel), joining Shelf 1 at top down with sc through both borders, WS together (the site's usual sc join), and the finished size at 15 x 15 = 4". An empty shelf or one that can't be crocheted is refused with the reason; nothing is changed. Shelf color (default #6f4e37), its optional name and the title are remembered in the bookshelf save. The single-design PDF must stay unchanged. Run `node tests/test_bookshelf_pdf.js`.
- Work goes on branch `fix/bookshelf-builder` (Netlify makes a free branch deploy for fix/* only). Never push to main or change Netlify settings until Samantha says so.

## Finishing plan (approved; see plans/finishing-plan.md)
- Size comes from the chart (no size picker). Samantha picks the project type in the PDF dialog: **Blanket, Pillow, Wall hanging, Chart only** (bags later). W = sts across incl. border stitches, R = rows incl. chain; generic text with counts swapped in.
- **Envelope border**: knot tail pairs and trim ~1"; base round of loose surface sl st (~W top/bottom, R per side, 1 per row end); back flap in back loops (hdc, ch 2 corners; rnd 2 with (hdc, ch 2, hdc) corners); front flap in the other loops; join flaps with sc enclosing tails, 3 sc in corners. Adds ~1"/side: finished ≈ (W·4/15+2)" x (R·4/15+2)".
- **Border color** choice: Color A, Color B, or "your own color".
- **Pillow**: back panel ch W, rows to match R; join WS together with sc, 3 sc corners; insert form before closing.
- **Wall hanging**: rod pocket ~6 rows sc across the top, fold and sew; or evenly spaced tabs.
- Still pending: bags, per-color yarn estimate, Etsy link.
