/* Bookshelf batch 5: one PDF for the whole bookshelf. A section per shelf (picture, books, colors, written rows,
   chart), then an envelope border on each panel in the shelf color, joining and the finished size.
   Nothing on the shelves is changed. The single-design PDF stays exactly as it was.
   Run from any directory: node tests/test_bookshelf_pdf.js. No packages needed. */
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const app = require('./app_harness.js');
const { jsPDF } = require('../site/vendor/jspdf.umd.min.js');
const site = path.resolve(__dirname, '../site');
const quiet = { log() {}, warn() {}, error() {} };
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGMUCk9lYGBgYmBgYGBgAAAJfwDSXmT7LAAAAABJRU5ErkJggg==';
const tests = [], test = (name, fn) => tests.push([name, fn]);
const plain = v => JSON.parse(JSON.stringify(v));

function setup(pdfSource) {
  const a = app({ logger: quiet, fetch: async () => { throw new Error('no logo in tests'); } });
  a.context.document.createTextNode = t => ({ textContent: t, children: [] });
  const mk = a.context.document.createElement;
  a.context.document.createElement = () => { const e = mk(); e.toDataURL = () => PNG; return e; };
  const saved = [], text = [];
  a.window.jspdf = { jsPDF: function (opts) { const doc = new jsPDF(opts), original = doc.text.bind(doc);
    doc.text = (s, ...args) => { text.push(...[].concat(s).map(String)); return original(s, ...args); };
    doc.save = name => { saved.push({ doc, name }); return doc; }; return doc; } };
  vm.runInContext(pdfSource || fs.readFileSync(path.join(site, 'pdf.js'), 'utf8'), a.context, { filename: 'pdf' });
  for (const f of ['shelf', 'bookshelf']) vm.runInContext(fs.readFileSync(path.join(site, f + '.js'), 'utf8'), a.context, { filename: f });
  const B = a.window.MosaicBookshelf, S = a.window.MosaicShelf;
  Object.assign(B.state, { height: 32, length: 121, background: '#2d2240', shelfColor: '#6f4e37', sel: null, pick: null, hist: [], msg: '' });
  B.state.shelves = [
    { books: [{ genre: 'Horror', width: 7, height: 25 }, { genre: 'Mystery', width: 5, height: 28 }, { genre: 'Sci-Fi', width: 9, height: 22 }, { genre: 'Romance', width: 7, height: 30 }] },
    { books: [{ genre: 'Fantasy', width: 9, height: 27 }, { kind: 'knick', name: 'Butterfly', hex: '#e5d679', rows: ['1111', '1111', '1111'], width: 3, height: 4 }, { genre: 'Horror', width: 5, height: 20 }] }];
  B.show();
  const submit = async (title = 'My Bookshelf') => { a.ids.get('bsPdfTitle').value = title; await a.ids.get('bsPdfForm').onsubmit({ preventDefault() {} }); };
  return { ...a, B, S, saved, text, submit, all: () => text.join(' ').replace(/\s+/g, ' ') };
}

test('Make bookshelf PDF opens the dialog with the size, and the PDF has a section for every shelf', async a => {
  a.click('shPdf'); assert.equal(a.ids.get('bsPdfDlg').open, true);
  assert.match(a.ids.get('bsPdfSize').textContent, /2 shelves, each 34 sts × 121 rows/);
  assert.match(a.ids.get('bsPdfSize').textContent, /about 34.5" wide × 21" tall/);
  await a.submit();
  assert.equal(a.saved.length, 1, 'one PDF'); assert.equal(a.saved[0].name, 'My Bookshelf - The Yarn Side.pdf');
  assert.equal(a.ids.get('bsPdfDlg').open, false, 'dialog closes');
  const t = a.all();
  for (const s of ['Shelf 1', 'Shelf 2']) {
    assert.ok(a.text.includes(s), s + ' has its own page');
    assert.ok(a.text.some(x => x.startsWith(s + ' - Written Instructions')), s + ' written rows');
    assert.ok(a.text.some(x => x.startsWith(s + ' - Chart - Rows 1 to')), s + ' chart');
  }
  assert.match(t, /Book 1 - Horror: rows 2-8 \(7 rows wide\), 25 sts tall/);
  assert.match(t, /Knick-knack "Butterfly"/);
  assert.match(t, /Written rows and charts for 2 shelf panels/);
  const data = Buffer.from(a.saved[0].doc.output('arraybuffer')); assert.equal(data.subarray(0, 4).toString(), '%PDF');
  if (process.env.MOSAIC_TEST_OUTPUT) { fs.mkdirSync(process.env.MOSAIC_TEST_OUTPUT, { recursive: true }); fs.writeFileSync(path.join(process.env.MOSAIC_TEST_OUTPUT, 'bookshelf.pdf'), data); }
});

test('the pictures leave out the BS and the row 0 chain (the border hides them), and the cover shows the finished size', async a => {
  const real = a.window.MosaicPDF.build, opts = []; a.window.MosaicPDF.build = o => { opts.push(o); return real(o); };
  const draws = [], mk = a.context.document.createElement;
  a.context.document.createElement = (...args) => { const e = mk(...args), ctx = e.getContext && e.getContext('2d');
    if (ctx) { const d = ctx.drawImage; ctx.drawImage = (...v) => { draws.push(v.slice(1)); return d && d.apply(ctx, v); }; e.getContext = () => ctx; }
    return e; };
  await a.submit();
  const o = opts[0], b = Math.round(9 * 15 / 4);
  assert.equal(o.previewW, 121 * 9 + 2 * b, 'each panel is 121 rows wide, no chain');
  assert.equal(o.previewH, 2 * 32 * 9 + 3 * b, 'each panel is 32 sts tall, no BS');
  assert.ok(draws.some(v => v.length === 8 && v[0] === 30 + 9 && v[1] === 30 && v[2] === 32 * 9 && v[3] === 121 * 9), 'crop skips the BS column and stops above the chain');
  assert.match(a.all(), /Finished size: about 34.5" wide x 21" tall/);
});

test('each shelf\'s written rows are exactly the ones Open in Design gives for that shelf', async a => {
  await a.submit(); const t = a.all();
  for (const i of [0, 1]) {
    a.B.openInDesign(i); const D = a.derive();
    const dirs = a.window.MosaicWritten.directions(D.X, a.st.plan, { yarnOf: a.window.MosaicColors.yarnOf }).split('\n').filter(l => /^Row \d+ \(/.test(l));
    assert.ok(dirs.some(l => l.startsWith('Row 121 (')));
    for (const r of [1, 2, 9, 60, 121]) { const body = dirs.find(l => l.startsWith(`Row ${r} (`)).replace(/^Row \d+ \([^)]*\):\s*/, '');
      assert.ok(t.includes(body.split(', ')[0]), `shelf ${i + 1} row ${r} is in the PDF`); }
    const res = a.S.build(a.B.shelfFor(i)); assert.deepEqual(plain(res.X), plain(D.X), 'same stitches as Design');
  }
});

test('envelope border on each panel in the shelf color, joining top to bottom, and the finished size', async a => {
  a.click('shPdf'); a.ids.get('bsPdfShelfName').value = 'Walnut'; await a.submit(); const t = a.all();
  assert.ok(a.text.includes('Finishing: Bookshelf'));
  assert.match(t, /Give each panel its own envelope border, in the shelf color \(Walnut\)/);
  assert.match(t, /about 122 sl st along the top edge and 122 along the bottom edge/);
  assert.match(t, /right into the edge stitches\. Along the top and bottom of the shelf, work 1 sl st into the BS at the end of each row/);
  assert.match(t, /Across the left end, work into the row 0 chain, and across the right end, into the last row \(row 121\)/);
  assert.match(t, /about 34 sl st across each end, about 312 sl st in all/);
  assert.ok(a.text.includes('Joining the shelves as you close the border'));
  assert.match(t, /Shelf 1 is the top shelf\. Work its whole envelope border, including the close round/);
  assert.match(t, /work each sc through both flaps of Shelf 2 and then under both loops of the matching sc of Shelf 1's close round/);
  assert.match(t, /The whole bookshelf \(2 shelves\) is about 34.5" wide x 21" tall/);
  assert.match(t, /work Rnd 2 as sl st in each st instead of hdc, so the board between shelves stays thin/);
  assert.match(t, /about 1" deep, about the same as the outside border/);
  assert.match(t, /Shelf color: the envelope borders and joining/);
  assert.equal(a.B.state.shelfColor, '#6f4e37'); assert.equal(JSON.parse(a.storage.get('yarnside.bookshelf.v1')).shelfName, 'Walnut', 'remembered');
});

test('one shelf: a border and its size, no joining', async a => {
  a.B.state.shelves.pop(); a.B.show(); a.click('shPdf'); await a.submit(); const t = a.all();
  assert.equal(a.text.some(x => x.startsWith('Joining the shelves')), false);
  assert.match(t, /The finished shelf is about 34.5" wide x 11" tall/);
});

test('nothing on the shelves changes when the PDF is made', async a => {
  const before = JSON.stringify(a.B.state.shelves); a.click('shPdf'); await a.submit();
  assert.equal(JSON.stringify(a.B.state.shelves), before); assert.equal(a.B.state.hist.length, 0, 'nothing to undo');
});

test('an empty shelf or a shelf that can\'t be crocheted is refused with the reason, and nothing is changed', async a => {
  a.B.state.shelves.push({ books: [] }); a.B.show(); a.click('shPdf');
  assert.notEqual(a.ids.get('bsPdfDlg').open, true, 'dialog not opened'); assert.match(a.ids.get('shNote').innerHTML, /Shelf 3 has no books yet/);
  a.B.state.shelves.pop(); a.B.state.shelves[0].books[1].height = 40; a.B.show(); a.click('shPdf');
  assert.match(a.ids.get('shNote').innerHTML, /Shelf 1 can't be crocheted yet: Book 2 is 40 stitches tall/);
  assert.equal(a.B.state.shelves[0].books[1].height, 40, 'nothing changed to make it work'); assert.equal(a.saved.length, 0);
});

test('a title is needed', async a => {
  a.click('shPdf'); await a.submit('  '); assert.equal(a.saved.length, 0); assert.match(a.ids.get('bsPdfNote').innerHTML, /type a title/);
});

test('the single-design PDF is exactly as it was before batch 5, apart from the base round wording she asked for', async () => {
  const { execSync } = require('node:child_process');
  let old; try { old = execSync('git show e01c7e1:site/pdf.js', { cwd: site, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }); } catch (e) { console.log('  (skipped: no git history here)'); return; }
  // the one change she asked for (Dec 13): the envelope border's base round goes right into the edge stitches
  const line = src => src.match(/`Base round: with RS facing, loosely surface slip stitch around the piece[^`]*`/)[0];
  const was = line(old), now = line(fs.readFileSync(path.join(site, 'pdf.js'), 'utf8'));
  assert.match(was, /beside the BS on the sides/); assert.match(now, /right into the edge stitches/);
  assert.ok(old.includes(was)); old = old.replace(was, now);
  // and the C / D wording she asked to put away (Dec 13): it only shows when a design carries C or D
  for (const [from, to] of [
    ["Each row uses the A or B yarn shown on the chart. Extra colors C and D, when present, are carried along and used only where indicated. Cut the row yarn at the end of each row.'",
      "Each row uses the A or B yarn shown on the chart.' + (EX.Y ? ' Extra colors C and D, when present, are carried along and used only where indicated.' : '') + ' Cut the row yarn at the end of each row.'"],
    ["`Row numbers are printed on both sides, next to color swatches and labels for every yarn used in that row (for example, A1 + C2 + D). The first color is the row yarn; additional colors are carried strands. ${colorTxt}`",
      "EX.Y ? `Row numbers are printed on both sides, next to color swatches and labels for every yarn used in that row (for example, A1 + C2 + D). The first color is the row yarn; additional colors are carried strands. ${colorTxt}` : `Row numbers are printed on both sides, next to a color swatch and label for the yarn used in that row (for example, A1 or B2). ${colorTxt}`"]]) {
    assert.ok(old.includes(from), 'old wording found'); old = old.replace(from, to); }
  const run = async src => { const a = setup(src); a.window.MosaicRender.drawPreview = () => ({ width: 2, height: 2, toDataURL: () => PNG });
    a.open(['AAAAA', 'BABAB', 'AAAAA', 'BBABB', 'AAAAA']);
    for (const [project, border] of [['chart', 'A'], ['blanket', 'B'], ['pillow', 'C'], ['wall', 'A']]) {
      for (const [id, value] of Object.entries({ pdfTitle: 'Same', pdfNotes: 'n', pdfIdeas: '', pdfProject: project, pdfBorder: border })) a.ids.get(id).value = value;
      a.click('mkPdf'); await a.ids.get('pdfForm').onsubmit({ preventDefault() {} }); }
    return { text: a.text.slice(), pages: a.saved.map(s => s.doc.getNumberOfPages()) }; };
  const before = await run(old), after = await run(null);
  assert.deepEqual(after.pages, before.pages); assert.deepEqual(after.text, before.text);
  assert.ok(after.text.join(' ').replace(/\s+/g, ' ').includes('Up each side, work 1 sl st into the BS at the end of each row'), 'blanket border says where to work');
  assert.ok(!/C and D|carried/.test(after.text.join(' ')), 'no C / D wording for a design without them');
});

(async () => {
  let n = 0;
  for (const [name, fn] of tests) { await fn(setup()); n++; console.log('PASS', name); }
  console.log(`\n${n} bookshelf PDF checks passed`);
})().catch(e => { console.error(e); process.exit(1); });
