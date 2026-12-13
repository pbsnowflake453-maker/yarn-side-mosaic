/* Bookshelf batch 4: Open in Design. A shelf goes into the Design tab exactly as built (sideways chart),
   with no red squares, a real pattern PDF, and Save as a piece named after the shelf.
   Run from any directory: node tests/test_open_shelf.js. No packages needed. */
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const app = require('./app_harness.js');
const { jsPDF } = require('../site/vendor/jspdf.umd.min.js');
const site = path.resolve(__dirname, '../site');
const quiet = { log() {}, warn() {}, error() {} };
let checks = 0;
const tests = [];
const test = (name, fn) => tests.push([name, fn]);
const plain = v => JSON.parse(JSON.stringify(v));   // values from the page's own context

function setup() {
  const a = app({ logger: quiet, fetch: async () => { throw new Error('no logo in tests'); } });
  a.context.document.createTextNode = t => ({ textContent: t, children: [] });
  for (const f of ['shelf', 'bookshelf']) vm.runInContext(fs.readFileSync(path.join(site, f + '.js'), 'utf8'), a.context, { filename: f });
  const B = a.window.MosaicBookshelf, S = a.window.MosaicShelf;
  Object.assign(B.state, { height: 32, length: 121, background: '#2d2240', sel: null, pick: null, hist: [], msg: '' });
  B.state.shelves = [
    { books: [{ genre: 'Horror', width: 7, height: 25 }, { genre: 'Mystery', width: 5, height: 28 }, { genre: 'Sci-Fi', width: 9, height: 22 }, { genre: 'Romance', width: 7, height: 30 }] },
    { books: [] }];
  B.show();
  const walk = (e, fn) => { if (fn(e)) return e; for (const c of e.children || []) { const r = walk(c, fn); if (r) return r; } return null; };
  const card = i => a.ids.get('shelves').children[i];
  const openBtn = i => walk(card(i), e => typeof e.className === 'string' && e.className.includes('openDesign'));
  return { ...a, B, S, openBtn, top: () => a.st.d.P.slice().reverse().map(r => r.join('')) };
}

test('each shelf has an Open in Design button; an empty shelf can\'t be opened', a => {
  assert.ok(a.openBtn(0), 'shelf 1 has the button'); assert.equal(a.openBtn(0).disabled, false);
  assert.ok(a.openBtn(1), 'shelf 2 has the button'); assert.equal(a.openBtn(1).disabled, true, 'no books, nothing to open');
  a.B.openInDesign(1); assert.equal(a.st.d, null); assert.match(a.ids.get('shNote').innerHTML, /no books yet/);
});

test('Open in Design puts the sideways chart in Design exactly as built, with no red squares', a => {
  const res = a.S.build(a.B.shelfFor(0));
  a.openBtn(0).onclick({});
  assert.equal(a.st.view, 'design');
  assert.deepEqual(plain(a.top()), plain(res.rows), 'same chart, nothing changed');
  assert.equal(a.st.d.P.length, 121, 'rows run along the shelf'); assert.equal(a.st.d.P[0].length, 32, 'stitches = shelf height');
  assert.deepEqual(plain(a.st.plan.A.map(e => e.hex)), ['#2d2240']);
  assert.deepEqual(plain(a.st.plan.B.map(e => [e.row, e.hex])), plain(res.plan.B.map(e => [e.row, e.hex])), 'each book keeps its genre color');
  const D = a.derive(); assert.equal(D.n, 0, 'no red trouble spots'); assert.equal(D.two.length, 0, 'no rows with two carried strands');
  assert.ok(a.st.d.G.every(r => r.every(v => !v)), 'no leaning stitches added');
  assert.ok(a.st.d.yarn.every(y => y == null), 'usual A and B rows');
  assert.equal(a.st.hist.length, 0, 'nothing to undo: it was opened, not edited');
  assert.match(a.ids.get('dNote').innerHTML, /Opened shelf 1 .*Nothing has been changed/);
  assert.match(a.ids.get('dNote').innerHTML, /don't go back to the Bookshelf/);
  assert.equal(a.st.d.reference.label, 'Starting design');
});

test('Save keeps it in My pieces as "Shelf 1", with its colors', a => {
  a.B.openInDesign(0); a.click('saveDesign');
  const lib = JSON.parse(a.storage.get('yarnside.pieces.v1'));
  assert.equal(lib.length, 1); assert.equal(lib[0].name, 'Shelf 1');
  assert.deepEqual(lib[0].rows, plain(a.S.build(a.B.shelfFor(0)).rows));
  assert.deepEqual(lib[0].plan.B.map(e => e.hex), plain(a.S.build(a.B.shelfFor(0)).plan.B.map(e => e.hex)));
});

test('a piece opened from My pieces still saves with the usual name', a => {
  a.B.openInDesign(0); a.click('saveDesign');
  const p = a.window.MosaicCombine._st.lib[0];
  a.window.MosaicApp.openDesign(p.rows, p.plan, [], 'Opened', p.yarn, p.reference); a.click('saveDesign');
  assert.equal(a.window.MosaicCombine._st.lib[1].name, 'Design 2');
});

test('a design opened from a saved piece shows Update and Save as a new piece; others show only Save', a => {
  assert.match(fs.readFileSync(path.join(site, 'index.html'), 'utf8'), /id="saveUpdate" hidden/, 'no Update button before anything is opened');
  a.B.openInDesign(0); assert.equal(a.ids.get('saveUpdate').hidden, true, 'a shelf chart is not a saved piece');
  a.click('saveDesign');
  const MC = a.window.MosaicCombine, p = MC._st.lib[0];
  a.window.MosaicApp.openDesign(p.rows, p.plan, [], 'Opened', p.yarn, p.reference, p.name, p.id);
  assert.equal(a.ids.get('saveUpdate').hidden, false); assert.match(a.ids.get('saveUpdate').textContent, /Update “Shelf 1”/);
  assert.equal(a.ids.get('saveDesign').textContent, 'Save as a new piece');
  a.st.d.P[0][0] = a.st.d.P[0][0] === 'A' ? 'B' : 'A';
  a.click('saveUpdate');
  assert.equal(MC._st.lib.length, 1, 'updated in place'); assert.equal(MC._st.lib[0].id, p.id); assert.equal(MC._st.lib[0].name, 'Shelf 1');
  assert.equal(MC._st.lib[0].rows[MC._st.lib[0].rows.length - 1][0], a.st.d.P[0][0], 'the change was saved');
  a.click('saveDesign');
  assert.equal(MC._st.lib.length, 2, 'a new piece'); assert.equal(a.st.d.pieceId, MC._st.lib[1].id, 'Update now goes to the new piece');
  a.window.MosaicApp.openDesign(p.rows, p.plan, [], 'Opened', p.yarn, p.reference);
  assert.equal(a.ids.get('saveUpdate').hidden, true, 'a design not opened from a piece has no Update button');
  assert.equal(a.ids.get('saveDesign').textContent, 'Save design as piece');
  a.window.MosaicApp.openDesign(p.rows, p.plan, [], 'Opened', p.yarn, p.reference, p.name, p.id);
  MC._st.lib.splice(0, 1); a.click('saveUpdate');
  assert.equal(a.ids.get('saveUpdate').hidden, true, 'the piece was deleted, so Update goes away'); assert.equal(MC._st.lib.length, 1);
  checks += 1;
});

test('a design you changed in Design is only replaced if you say OK', a => {
  a.window.MosaicApp.openDesign(['AAA', 'BBB', 'AAA'], null, [], 'Test'); a.st.hist.push('edited');
  a.context.confirm = () => false; a.B.openInDesign(0);
  assert.deepEqual(plain(a.top()), ['AAA', 'BBB', 'AAA'], 'your design is still there');
  assert.match(a.ids.get('shNote').innerHTML, /Nothing was opened/);
  a.context.confirm = () => true; a.B.openInDesign(0); assert.equal(a.st.d.P.length, 121);
});

test('a shelf that can\'t be crocheted isn\'t opened, and the reason is shown', a => {
  a.B.state.shelves[0].books[1].height = 40;   // taller than the shelf: only possible in a damaged save
  a.B.openInDesign(0);
  assert.equal(a.st.d, null); assert.match(a.ids.get('shNote').innerHTML, /can't be opened in Design yet: Book 2 is 40 stitches tall/);
  assert.equal(a.B.state.shelves[0].books[1].height, 40, 'nothing changed to make it work');
});

test('a shelf with a knick-knack opens with no red squares', a => {
  const butterfly = { kind: 'knick', name: 'Frame', hex: '#e5d679', rows: ['1111', '1001', '1111'], width: 3, height: 4 };
  assert.equal(a.S.knickProblem(butterfly), '');
  a.B.state.shelves[0].books.splice(2, 0, butterfly); a.B.show();
  a.B.openInDesign(0);
  assert.equal(a.st.d.P.length, 121); assert.equal(a.derive().n, 0);
});

test('the opened shelf makes a real pattern PDF', async a => {
  const saved = [];
  a.window.jspdf = { jsPDF: function (opts) { const doc = new jsPDF(opts); doc.save = name => { saved.push({ doc, name }); return doc; }; return doc; } };
  vm.runInContext(fs.readFileSync(path.join(site, 'pdf.js'), 'utf8'), a.context);
  a.window.MosaicRender.drawPreview = () => ({ width: 2, height: 2, toDataURL: () => 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGMUCk9lYGBgYmBgYGBgAAAJfwDSXmT7LAAAAABJRU5ErkJggg==' });
  a.B.openInDesign(0);
  for (const [id, value] of Object.entries({ pdfTitle: 'Shelf 1', pdfNotes: '', pdfIdeas: '', pdfProject: 'chart', pdfBorder: 'A' })) a.ids.get(id).value = value;
  a.click('mkPdf'); assert.equal(a.ids.get('pdfDlg').open, true, 'no red squares, so the PDF form opens');
  await a.ids.get('pdfForm').onsubmit({ preventDefault() {} });
  assert.equal(saved.length, 1); assert.equal(Buffer.from(saved[0].doc.output('arraybuffer')).subarray(0, 4).toString(), '%PDF');
});

(async () => {
  for (const [name, fn] of tests) { await fn(setup()); checks++; console.log('PASS', name); }
  console.log(`${checks} open-in-Design checks passed`);
})().catch(e => { console.error(e); process.exit(1); });
