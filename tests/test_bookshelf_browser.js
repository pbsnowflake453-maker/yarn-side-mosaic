// Bookshelf tab in a real browser at phone width. Needs Playwright (`npm i playwright`) and a server:
//   cd site && python3 -m http.server 8765      then: node tests/test_bookshelf_browser.js
// Screenshots go to MOSAIC_TEST_OUTPUT if set.
let chromium; try { ({ chromium } = require('playwright')); } catch (e) { console.log('SKIP: Playwright is not installed (npm i playwright).'); process.exit(0); }
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const URL = process.env.MOSAIC_URL || 'http://localhost:8765/', OUT = process.env.MOSAIC_TEST_OUTPUT;
const shot = async (p, name) => { if (OUT) { fs.mkdirSync(OUT, { recursive: true }); await p.screenshot({ path: path.join(OUT, name + '.png'), fullPage: true }); } };

(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && errs.push(m.text()));
  await p.goto(URL); await p.evaluate(() => localStorage.clear()); await p.reload();
  await p.tap('[data-view="bookshelf"]'); await p.waitForSelector('#bookshelfView:not([hidden])');
  const S = () => p.evaluate(() => JSON.parse(JSON.stringify({ height: window.MosaicBookshelf.state.height, shelves: window.MosaicBookshelf.state.shelves, sel: window.MosaicBookshelf.state.sel })));
  assert.equal((await S()).shelves.length, 2, 'starts with two empty shelves');
  assert.equal(await p.inputValue('#shH'), '32');

  // add five books to shelf 1 and vary them
  for (let k = 0; k < 5; k++) await p.locator('.shelfCard[data-shelf="0"] .addBook').tap();
  let s = await S(); assert.equal(s.shelves[0].books.length, 5); assert.deepEqual(s.sel, { s: 0, b: 4 });
  await p.tap('#bookBox [data-width="9"]'); await p.tap('#bookBox [data-genre="Horror"]');
  await p.fill('#bkHeight', '20'); await p.press('#bkHeight', 'Enter');
  s = await S(); assert.deepEqual(s.shelves[0].books[4], { genre: 'Horror', width: 9, height: 20 });
  await p.tap('#bkTaller'); s = await S(); assert.equal(s.shelves[0].books[4].height, 21);
  // too tall is refused, the book is left alone
  await p.fill('#bkHeight', '40'); await p.press('#bkHeight', 'Enter');
  assert.match(await p.textContent('#shNote'), /room for books up to 31/); s = await S(); assert.equal(s.shelves[0].books[4].height, 21);
  // move left, then up/down a shelf
  await p.tap('#bkLeft'); s = await S(); assert.equal(s.shelves[0].books[3].genre, 'Horror'); assert.deepEqual(s.sel, { s: 0, b: 3 });
  await p.tap('#bkDown'); s = await S(); assert.equal(s.shelves[1].books[0].genre, 'Horror'); assert.equal(s.shelves[0].books.length, 4);
  assert.ok(await p.isDisabled('#bkDown'), 'no shelf below the last one');
  await shot(p, 'bookshelf_edit');

  // tap a book on the picture selects it
  const cv = p.locator('.shelfCard[data-shelf="0"] canvas'); const box = await cv.boundingBox();
  const L = await p.evaluate(() => window.MosaicBookshelf.layout(0));
  const bk = L.books[2]; await p.mouse.click(box.x + (bk.x0 + bk.x1) / 2 / L.rows * box.width, box.y + box.height - 6);
  s = await S(); assert.deepEqual(s.sel, { s: 0, b: 2 });

  // shelf can't get shorter than its tallest book; nothing changes
  const tallest = Math.max(...s.shelves.flatMap(x => x.books.map(q => q.height)));
  await p.fill('#shH', String(tallest)); await p.press('#shH', 'Enter');
  assert.match(await p.textContent('#shNote'), /Make that book shorter first/); assert.equal((await S()).height, 32);
  await p.fill('#shH', '36'); await p.press('#shH', 'Enter'); assert.equal((await S()).height, 36);

  // remove and undo
  await p.tap('#bkRemove'); assert.equal((await S()).shelves[0].books.length, 3);
  await p.tap('#shUndo'); assert.equal((await S()).shelves[0].books.length, 4);

  // the picture matches what shelf.js builds, and every shelf passes the stitch checker
  const checked = await p.evaluate(() => [0, 1].map(i => { const r = window.MosaicShelf.build(window.MosaicBookshelf.shelfFor(i)), L = window.MosaicBookshelf.layout(i);
    return { ok: r.ok, rows: r.ok && r.size.rows === L.rows, at: r.ok && r.books.every((b, k) => b.from === L.books[k].x0 + 1 && b.to === L.books[k].x1), bad: r.ok ? window.Mosaic.check(r.F).bad.length : -1 }; }));
  checked.forEach(c => assert.deepEqual(c, { ok: true, rows: true, at: true, bad: 0 }));

  // nothing sticks out sideways on a phone
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'no sideways scrolling');
  // it is still there after a reload
  const before = await S(); await p.reload(); await p.tap('[data-view="bookshelf"]');
  const after = await S(); assert.deepEqual(after.shelves, before.shelves); assert.equal(after.height, 36);
  await shot(p, 'bookshelf_saved');

  assert.deepEqual(errs, [], 'no page errors'); console.log('PASS bookshelf tab (phone width)'); await b.close();
})().catch(e => { console.error(e); process.exit(1); });
