/* Bookshelf tab (bookshelf.js) with a small stand-in page: no browser or packages needed.
   Run from any directory: node tests/test_bookshelf.js. Layout on a real phone is checked in
   tests/test_bookshelf_browser.js (Playwright) or by opening the site. */
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const site = path.resolve(__dirname, '../site');
let checks = 0;
function test(name, fn) { fn(); checks++; console.log('PASS', name); }

function page(storage = new Map()) {
  const ids = new Map();
  function element(tag = 'div', id = '') {
    const e = { tagName: tag.toUpperCase(), id, children: [], className: '', dataset: {}, style: {}, value: '', disabled: false, hidden: false, type: '', clientWidth: 360, attrs: {},
      _text: '', get textContent() { return this._text + this.children.map(c => c.textContent).join(''); }, set textContent(v) { this.children = []; this._text = String(v); },
      innerHTML: '', append(...a) { this.children.push(...a); }, prepend(...a) { this.children.unshift(...a); }, setAttribute(k, v) { this.attrs[k] = v; },
      getContext: () => new Proxy({}, { get: (o, k) => (k in o ? o[k] : () => {}), set: (o, k, v) => (o[k] = v, true) }),
      getBoundingClientRect() { return { left: 0, top: 0, width: parseFloat(this.style.width) || this.width || 100, height: parseFloat(this.style.height) || 100 }; } };
    return e;
  }
  const html = fs.readFileSync(path.join(site, 'index.html'), 'utf8');
  for (const m of html.matchAll(/id="([^"]+)"/g)) ids.set(m[1], element('div', m[1]));
  const ctx = { localStorage: { getItem: k => (storage.has(k) ? storage.get(k) : null), setItem: (k, v) => storage.set(k, String(v)) }, console, setTimeout, clearTimeout, JSON,
    addEventListener() {}, devicePixelRatio: 2,
    document: { getElementById: id => ids.get(id), createElement: t => element(t), createTextNode: t => ({ textContent: t, children: [] }) } };
  ctx.window = ctx; vm.createContext(ctx);
  for (const f of ['engine', 'shelf', 'bookshelf']) vm.runInContext(fs.readFileSync(path.join(site, f + '.js'), 'utf8'), ctx, { filename: f });
  const walk = (e, fn) => { if (fn(e)) return e; for (const c of e.children || []) { const r = walk(c, fn); if (r) return r; } return null; };
  const find = fn => walk(ids.get('shelves'), fn) || walk(ids.get('shGenres'), fn);
  const B = ctx.MosaicBookshelf;
  B.show();
  return { ctx, ids, storage, B, find, st: () => JSON.parse(JSON.stringify({ height: B.state.height, shelves: B.state.shelves, sel: B.state.sel, genres: B.state.genres })),
    tap: fn => { const e = find(fn); assert.ok(e, 'button is on the page'); assert.ok(!e.disabled, 'button can be tapped'); e.onclick({}); },
    byId: id => find(e => e.id === id), note: () => ids.get('shNote').innerHTML };
}

test('the tab starts with two empty shelves, 32 stitches tall', () => {
  const P = page(); const s = P.st();
  assert.equal(s.shelves.length, 2); assert.equal(s.height, 32); assert.equal(P.ids.get('shH').value, 32);
  assert.match(P.ids.get('shelves').textContent, /No books yet/);
});

function withBooks() {
  const P = page();
  const card = i => P.ids.get('shelves').children[i];
  P.addTo = i => { const b = (function f(e) { if (e.className === 'addBook') return e; for (const c of e.children || []) { const r = f(c); if (r) return r; } })(card(i)); b.onclick({}); };
  for (let k = 0; k < 5; k++) P.addTo(0);
  return P;
}

test('Add book adds after the tapped book and opens it', () => {
  const P = withBooks(), s = P.st();
  assert.equal(s.shelves[0].books.length, 5); assert.deepEqual(s.sel, { s: 0, b: 4 });
  assert.deepEqual(s.shelves[0].books.map(b => b.genre), ['Horror', 'Mystery', 'Sci-Fi', 'Fantasy', 'Literary'], 'each new book gets the next genre');
  assert.ok(s.shelves[0].books.every(b => b.width === 7 && b.height === 25));
  assert.ok(P.byId('bookBox'), 'book panel is open');
});

test('genre, width and height can be changed', () => {
  const P = withBooks();
  P.tap(e => e.dataset && e.dataset.width === 9); P.tap(e => e.dataset && e.dataset.genre === 'Romance' && e.tagName === 'BUTTON');
  const h = P.byId('bkHeight'); h.value = '20'; h.onchange();
  P.tap(e => e.id === 'bkTaller');
  assert.deepEqual(P.st().shelves[0].books[4], { genre: 'Romance', width: 9, height: 21 });
});

test('a book too tall for the shelf is refused and left alone', () => {
  const P = withBooks(); const h = P.byId('bkHeight'); h.value = '40'; h.onchange();
  assert.match(P.note(), /room for books up to 31/); assert.equal(P.st().shelves[0].books[4].height, 25);
  const h2 = P.byId('bkHeight'); h2.value = '2.5'; h2.onchange(); assert.match(P.note(), /1 stitch tall or more/);
  P.byId('bkHeight').value = '31'; P.byId('bkHeight').onchange(); assert.equal(P.st().shelves[0].books[4].height, 31);
  assert.ok(P.byId('bkTaller').disabled, 'no taller than the shelf allows');
});

test('books move left, right and between shelves', () => {
  const P = withBooks();
  P.tap(e => e.id === 'bkLeft'); let s = P.st(); assert.equal(s.shelves[0].books[3].genre, 'Literary'); assert.deepEqual(s.sel, { s: 0, b: 3 });
  P.tap(e => e.id === 'bkRight'); assert.equal(P.st().shelves[0].books[4].genre, 'Literary');
  assert.ok(P.byId('bkRight').disabled && P.byId('bkUp').disabled, 'nothing to the right, no shelf above');
  P.tap(e => e.id === 'bkDown'); s = P.st();
  assert.equal(s.shelves[0].books.length, 4); assert.deepEqual(s.shelves[1].books.map(b => b.genre), ['Literary']); assert.deepEqual(s.sel, { s: 1, b: 0 });
  P.tap(e => e.id === 'bkUp'); s = P.st(); assert.equal(s.shelves[0].books[4].genre, 'Literary');
});

test('the shelf can\'t get shorter than its tallest book; taller is fine', () => {
  const P = withBooks(); const H = P.ids.get('shH');
  H.value = '25'; H.onchange(); assert.match(P.note(), /needs to be at least 26/); assert.equal(P.st().height, 32);
  P.ids.get('shShorter').onclick(); assert.equal(P.st().height, 31);
  H.value = '40'; H.onchange(); assert.equal(P.st().height, 40);
  assert.equal(P.byId('bkHeight').max, 39, 'books can now be up to 39 tall');
});

test('remove book, remove shelf and add shelf can all be undone', () => {
  const P = withBooks();
  P.tap(e => e.id === 'bkRemove'); assert.equal(P.st().shelves[0].books.length, 4); assert.equal(P.st().sel, null);
  P.ids.get('shUndo').onclick(); assert.equal(P.st().shelves[0].books.length, 5); assert.deepEqual(P.st().sel, { s: 0, b: 4 });
  P.tap(e => e.tagName === 'BUTTON' && e.textContent === 'Remove shelf'); assert.equal(P.st().shelves.length, 1);
  P.ids.get('shUndo').onclick(); assert.equal(P.st().shelves.length, 2); assert.equal(P.st().shelves[0].books.length, 5);
  for (let k = 0; k < 4; k++) P.ids.get('shAddShelf').onclick();
  assert.equal(P.st().shelves.length, 6); assert.ok(P.ids.get('shAddShelf').disabled, 'up to 6 shelves');
});

test('every shelf built in the tab matches the picture and passes the stitch checker', () => {
  const P = withBooks();
  P.tap(e => e.dataset && e.dataset.width === 5); P.tap(e => e.id === 'bkDown');
  P.addTo(1); P.tap(e => e.dataset && e.dataset.width === 9);
  for (let i = 0; i < 2; i++) {
    const r = P.ctx.MosaicShelf.build(P.B.shelfFor(i)), L = P.B.layout(i);
    assert.equal(r.ok, true, JSON.stringify(r.problems)); assert.equal(r.size.rows, L.rows); assert.equal(r.size.stitches, 32);
    r.books.forEach((b, k) => { assert.equal(b.from, L.books[k].x0 + 1); assert.equal(b.to, L.books[k].x1); });
    assert.equal(P.ctx.Mosaic.check(r.F).bad.length, 0);
  }
  assert.equal(P.B.layout(0).rows, 121); assert.equal(P.B.layout(1).rows, 121, 'every shelf is the same length');
  const r0 = P.ctx.MosaicShelf.build(P.B.shelfFor(0)), last = r0.books[r0.books.length - 1];
  assert.ok(r0.F.slice(last.to).every(row => row.every(v => v === 0)), 'the rest of the shelf is background rows');
  assert.equal((121 - last.to) % 2, 1, 'an odd number of them');
});

test('one length for every shelf: extra space is background, and a full shelf refuses more books', () => {
  const P = page(); const Lb = P.ids.get('shL'); assert.equal(Lb.value, 121);
  Lb.value = '20'; Lb.onchange(); assert.match(P.note(), /odd number of rows, so the background after the last book comes out right. Try 19 or 21/);
  assert.equal(P.B.state.length, 121);
  Lb.value = '23'; Lb.onchange(); assert.equal(P.B.state.length, 23); assert.match(P.ids.get('shSize').textContent, /23 rows long/);
  const add = () => (function f(e) { if (e.className === 'addBook') return e; for (const c of e.children || []) { const r = f(c); if (r) return r; } })(P.ids.get('shelves').children[0]).onclick({});
  add(); add(); add();   // 1 + 7 + 1 + 7 + 1 at the end = 17 used, 6 free: the third book has to be narrower
  assert.deepEqual(P.st().shelves[0].books.map(b => b.width), [7, 7, 5], 'a new book is never wider than the one before, and only as wide as fits');
  assert.equal(P.B.free(0), 0); add(); assert.match(P.note(), /Shelf 1 has 0 rows free/); assert.equal(P.st().shelves[0].books.length, 3);
  P.tap(e => e.dataset && e.dataset.width === 7); assert.match(P.note(), /needs 2 more rows/); assert.equal(P.st().shelves[0].books[2].width, 5);
  Lb.value = '21'; Lb.onchange(); assert.match(P.note(), /shelf 1 need 23 rows/); assert.equal(P.B.state.length, 23);
  P.ids.get('shShorterL').onclick(); assert.equal(P.B.state.length, 23, 'minus refuses too');
  P.ids.get('shLonger').onclick(); assert.equal(P.B.state.length, 25);
  const r = P.ctx.MosaicShelf.build(P.B.shelfFor(0)); assert.equal(r.ok, true); assert.equal(r.size.rows, 25); assert.equal(P.ctx.Mosaic.check(r.F).bad.length, 0);
  // a book that won't fit on the other shelf stays put
  (function f(e) { if (e.className === 'addBook') return e; for (const c of e.children || []) { const r = f(c); if (r) return r; } })(P.ids.get('shelves').children[1]).onclick({});
  assert.deepEqual(P.st().sel, { s: 1, b: 0 });
  P.tap(e => e.id === 'bkUp'); assert.match(P.note(), /Shelf 1 has 2 rows free, and that needs 8 rows/);
  assert.equal(P.st().shelves[1].books.length, 1); assert.equal(P.st().shelves[0].books.length, 3);
});

test('changing a genre color recolors its books', () => {
  const P = withBooks();
  const inp = P.find(e => e.type === 'color' && e.dataset.genre === 'Horror'); inp.value = '#ff0000'; inp.onchange();
  const r = P.ctx.MosaicShelf.build(P.B.shelfFor(0)); assert.equal(r.books[0].hex, '#ff0000');
  P.ids.get('shResetGenres').onclick(); assert.equal(P.ctx.MosaicShelf.build(P.B.shelfFor(0)).books[0].hex, '#b24435');
  const bg = P.ids.get('shBg'); bg.value = '#101010'; bg.onchange(); assert.equal(P.ctx.MosaicShelf.build(P.B.shelfFor(0)).plan.A[0].hex, '#101010');
});

test('the bookshelf is saved on this device and comes back after a reload', () => {
  const P = withBooks(); P.ids.get('shTaller').onclick();
  const Q = page(P.storage), a = P.st(), b = Q.st();
  assert.deepEqual(b.shelves, a.shelves); assert.equal(b.height, 33); assert.equal(b.sel, null);
  P.ids.get('shLonger').onclick(); assert.equal(page(P.storage).B.state.length, 123, 'length is saved too');
});

test('a damaged save starts a fresh bookshelf instead of breaking the tab', () => {
  for (const bad of ['not json', '{"shelves":"x"}', '{"height":32,"background":"red","shelves":[{}]}']) {
    const P = page(new Map([['yarnside.bookshelf.v1', bad]])); assert.equal(P.st().shelves.length, 2); assert.equal(P.st().height, 32);
  }
  // a saved book with a bad size is shown as a problem, not changed
  const saved = { height: 32, background: '#2d2240', shelves: [{ books: [{ genre: 'Horror', width: 6, height: 20 }] }] };
  const P = page(new Map([['yarnside.bookshelf.v1', JSON.stringify(saved)]]));
  assert.match(P.ids.get('shelves').textContent, /Book 1 is 6 rows wide/); assert.equal(P.st().shelves[0].books[0].width, 6);
});

console.log(`\n${checks} bookshelf tab checks passed`);
