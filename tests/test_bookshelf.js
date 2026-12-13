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

/* ---------- knick-knacks from My pieces (batch 3) ---------- */
// pieces as Design saves them: rows top first. These are already turned sideways (the chart's right edge is the shelf bottom).
const pieceOf = (name, bottomUp, extra = {}) => Object.assign({ id: name, name, kind: 'chart', rows: bottomUp.slice().reverse(), groups: [], yarn: [],
  plan: { A: [{ row: 1, hex: '#ffffff' }], B: [{ row: 2, hex: '#aa3300' }], C: [{ row: 1, hex: '#c8102e' }], D: [{ row: 1, hex: '#2e8b57' }] } }, extra);
const CUP = pieceOf('Cup', ['AAAAAA', 'ABBBBA', 'ABAABA', 'ABBBBA', 'AAAAAA']);
const LIB = [CUP,
  pieceOf('Two color', ['AAAAAA', 'ABBBBA', 'ABCCBA', 'ABBBBA', 'AAAAAA']),
  pieceOf('Wobbly', ['AAAA', 'ABBA', 'BAAB', 'ABBA', 'AAAA']),
  pieceOf('Tall', ['A'.repeat(40), 'A' + 'B'.repeat(38) + 'A', 'A' + 'B'.repeat(38) + 'A', 'A' + 'B'.repeat(38) + 'A', 'A'.repeat(40)])];
const withPieces = () => page(new Map([['yarnside.pieces.v1', JSON.stringify(LIB)]]));
const tapAddKnick = (P, i) => (function f(e) { if (/addKnick\b/.test(e.className)) return e; for (const c of e.children || []) { const r = f(c); if (r) return r; } })(P.ids.get('shelves').children[i]).onclick({});

test('the knick-knack list shows each saved piece, and why a piece can\'t be used', () => {
  const P = withPieces(); tapAddKnick(P, 0);
  const box = P.byId('pickBox'); assert.ok(box, 'list is open');
  const t = box.textContent;
  assert.match(t, /Cup/); assert.match(t, /Two color/); assert.match(t, /Wobbly/); assert.match(t, /Tall/);
  assert.doesNotMatch(t, /can't be crocheted sideways/, 'reasons stay hidden until a gray name is tapped');
  const adds = []; (function f(e) { if (e.className === 'addKnickOk') adds.push(e); (e.children || []).forEach(f); })(box);
  assert.equal(adds.length, 1, 'only the cup can be added');
  const why = name => { P.tap(e => /\bcant\b/.test(e.className || '') && e.textContent === name); return P.byId('pickBox').textContent; };
  assert.match(why('Two color'), /"Two color" uses more than the A and B letters\. Knick-knacks are one color for now/);
  assert.match(why('Wobbly'), /"Wobbly" can't be crocheted sideways/);
  const tall = why('Tall'); assert.match(tall, /"Tall" is 38 stitches tall, and the shelves have room for 31/); assert.doesNotMatch(tall, /Wobbly" can't/);
  assert.doesNotMatch(why('Tall'), /"Tall" is 38/, 'tapping it again hides the reason');
});

test('a knick-knack goes on the shelf as saved, stands on the shelf bottom and passes the stitch checker', () => {
  const P = withPieces(); P.addTo = i => (function f(e) { if (e.className === 'addBook') return e; for (const c of e.children || []) { const r = f(c); if (r) return r; } })(P.ids.get('shelves').children[i]).onclick({});
  P.addTo(0); P.addTo(0); P.tap(e => e.id === 'bkLeft');   // select book 1, so the knick-knack goes after it
  tapAddKnick(P, 0); P.tap(e => e.className === 'addKnickOk');
  const books = P.st().shelves[0].books;
  assert.equal(books.length, 3); assert.equal(books[1].kind, 'knick'); assert.equal(books[1].name, 'Cup'); assert.deepEqual(P.st().sel, { s: 0, b: 1 });
  assert.deepEqual(books[1].rows, ['1111', '1001', '1111']);
  assert.match(P.note(), /Added the knick-knack "Cup" to shelf 1/);
  const r = P.ctx.MosaicShelf.build(P.B.shelfFor(0)); assert.equal(r.ok, true, JSON.stringify(r.problems));
  assert.equal(P.ctx.Mosaic.check(r.F).bad.length, 0);
  const k = r.books[1]; assert.equal(k.kind, 'knick'); assert.equal(k.from % 2, 0); assert.equal(k.to % 2, 0); assert.equal(k.hex, '#aa3300');
  assert.equal(r.F[k.from - 1][31], 0, 'one background stitch under it'); assert.equal(r.F[k.from - 1][30], 1, 'it stands on the base');
  assert.equal(r.F[k.from][30], 1); assert.equal(r.F[k.from][29], 0, 'the hollow of the cup is background');
  assert.match(P.ids.get('shelves').children[0].textContent, /2 books · 1 knick-knack/);
  assert.match(P.byId('bookBox').textContent, /Knick-knack "Cup" on shelf 1/);
  // books after it still count as books
  P.tap(e => e.id === 'bkRight'); assert.match(P.byId('bookBox').textContent, /Knick-knack "Cup"/);
});

test('a knick-knack can be recolored, moved and removed, and is saved with the bookshelf', () => {
  const P = withPieces(); tapAddKnick(P, 0); P.tap(e => e.className === 'addKnickOk');
  const c = P.byId('kkColor'); c.value = '#00ff00'; c.onchange();
  assert.equal(P.ctx.MosaicShelf.build(P.B.shelfFor(0)).books[0].hex, '#00ff00');
  P.tap(e => e.id === 'bkDown'); assert.equal(P.st().shelves[1].books[0].kind, 'knick');
  const Q = page(P.storage); assert.deepEqual(Q.st().shelves, P.st().shelves, 'comes back after a reload');
  P.tap(e => e.id === 'bkRemove'); assert.equal(P.st().shelves[1].books.length, 0); assert.match(P.note(), /Knick-knack removed/);
  P.ids.get('shUndo').onclick(); assert.equal(P.st().shelves[1].books.length, 1);
});

test('a knick-knack is refused when the shelf is full or too short for it, and nothing changes', () => {
  const P = withPieces(); const Lb = P.ids.get('shL'); Lb.value = '3'; Lb.onchange(); assert.equal(P.B.state.length, 3);
  tapAddKnick(P, 0); P.tap(e => /\bcant\b/.test(e.className || '') && e.textContent === 'Cup'); assert.match(P.byId('pickBox').textContent, /Shelf 1 has 1 row free, and that needs 3 rows for "Cup"/);
  assert.equal(P.st().shelves[0].books.length, 0);
  const H = P.ids.get('shH'); H.value = '33'; H.onchange(); Lb.value = '121'; Lb.onchange();
  tapAddKnick(P, 0); tapAddKnick(P, 0); P.tap(e => e.className === 'addKnickOk');
  H.value = '4'; H.onchange(); assert.match(P.note(), /The knick-knack "Cup" on shelf 1 is 4 stitches tall, so the shelf needs to be at least 5\. Take it off that shelf first/);
  assert.equal(P.st().height, 33);
});

test('a knick-knack can be raised and lowered on its shelf, never past the top, and it still passes the stitch checker', () => {
  const P = withPieces(); P.addTo = i => (function f(e) { if (e.className === 'addBook') return e; for (const c of e.children || []) { const r = f(c); if (r) return r; } })(P.ids.get('shelves').children[i]).onclick({});
  P.addTo(0); tapAddKnick(P, 0); P.tap(e => e.className === 'addKnickOk');
  assert.equal(P.byId('kkLower').disabled, true, 'it starts resting on the shelf');
  assert.match(P.byId('bookBox').textContent, /resting on the shelf \(can go up 27\)/);
  for (let i = 0; i < 5; i++) P.tap(e => e.id === 'kkRaise');
  assert.equal(P.st().shelves[0].books[1].lift, 5); assert.match(P.note(), /Raised 5 stitches above the shelf/);
  let r = P.ctx.MosaicShelf.build(P.B.shelfFor(0)); assert.equal(r.ok, true, JSON.stringify(r.problems));
  assert.equal(P.ctx.Mosaic.check(r.F).bad.length, 0);
  const k = r.books[1]; assert.equal(k.lift, 5);
  assert.equal(r.F[k.from - 1][30], 0, 'nothing on the base any more'); assert.equal(r.F[k.from - 1][25], 1, 'its bottom is 5 stitches up');
  const Q = page(P.storage); assert.equal(Q.st().shelves[0].books[1].lift, 5, 'the height comes back after a reload');
  // never past the top of the shelf
  P.B.state.shelves[0].books[1].lift = 26; P.B.show(); P.tap(e => e.id === 'kkRaise');
  assert.equal(P.st().shelves[0].books[1].lift, 27); assert.equal(P.byId('kkRaise').disabled, true);
  const H = P.ids.get('shH'); H.value = '31'; H.onchange();
  assert.match(P.note(), /The knick-knack "Cup" on shelf 1 reaches 31 stitches up, so the shelf needs to be at least 32\. Lower it first/);
  assert.equal(P.st().height, 32, 'nothing changed');
  P.tap(e => e.id === 'kkFloor'); assert.equal('lift' in P.st().shelves[0].books[1], false, 'back on the shelf');
  r = P.ctx.MosaicShelf.build(P.B.shelfFor(0)); assert.equal(r.F[r.books[1].from - 1][30], 1, 'resting on the base again');
  P.ids.get('shUndo').onclick(); assert.equal(P.st().shelves[0].books[1].lift, 27, 'Undo takes it back up');
});

test('a saved knick-knack that was changed by hand is shown as a problem, not fixed', () => {
  const saved = { height: 32, background: '#2d2240', shelves: [{ books: [{ kind: 'knick', name: 'Odd', hex: '#aa3300', rows: ['1111', '1111'] }] }] };
  const P = page(new Map([['yarnside.bookshelf.v1', JSON.stringify(saved)]]));
  assert.match(P.ids.get('shelves').textContent, /"Odd" is 2 rows along the shelf/); assert.deepEqual(P.st().shelves[0].books[0].rows, ['1111', '1111']);
});

test('Randomize fills the empty space on every shelf with random books, keeps what was there, and undoes in one tap', () => {
  const P = withPieces(); tapAddKnick(P, 0); P.tap(e => e.className === 'addKnickOk');
  const before = P.st().shelves[0].books[0];
  let seed = 7; const rng = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  P.B.randomize(rng); const s = P.st();
  assert.deepEqual(s.shelves[0].books[0], before, 'the knick-knack is untouched');
  assert.ok(s.shelves[0].books.length > 5 && s.shelves[1].books.length > 5);
  for (let i = 0; i < 2; i++) {
    assert.ok(P.B.free(i) < 6, 'no room left for even the narrowest book');
    s.shelves[i].books.filter(b => !b.kind).forEach(b => { assert.ok([5, 7, 9].includes(b.width)); assert.ok(b.height >= 22 && b.height <= 31); });
    const r = P.ctx.MosaicShelf.build(P.B.shelfFor(i)); assert.equal(r.ok, true, JSON.stringify(r.problems)); assert.equal(P.ctx.Mosaic.check(r.F).bad.length, 0);
  }
  assert.match(P.note(), /random books in the empty space/);
  P.ids.get('shUndo').onclick(); assert.equal(P.st().shelves[0].books.length, 1); assert.equal(P.st().shelves[1].books.length, 0);
  const Lb = P.ids.get('shL'); Lb.value = '5'; Lb.onchange(); P.ids.get('shRandom').onclick(); P.ids.get('shRandom').onclick();
  assert.match(P.note(), /Every shelf is full/);
});


test('Add detail picks a style at random in the background color; it can be changed, refused when too short, undone and saved', () => {
  const P = withBooks(), S = P.ctx.MosaicShelf;
  P.tap(e => e.id === 'bkDetailAdd');
  let b = P.st().shelves[0].books[4]; assert.ok(S.detailOf(b.detail), 'a detail was picked');
  assert.match(P.note(), /background color/);
  for (const d of S.DETAILS) { P.tap(e => e.dataset && e.dataset.detail === d.id); assert.equal(P.st().shelves[0].books[4].detail, d.id); }
  // the picture: detail squares are background, and the shelf passes the stitch checker
  const r = S.build(P.B.shelfFor ? P.B.shelfFor(0) : { height: 32, length: 121, books: P.st().shelves[0].books, genres: P.st().genres });
  assert.equal(r.ok, true); assert.equal(P.ctx.Mosaic.check(r.F).bad.length, 0);
  // too short for Stripes (needs 11): refused, nothing changes
  P.tap(e => e.dataset && e.dataset.detail === 'stripes'); P.byId('bkHeight').value = '9'; P.byId('bkHeight').onchange();
  assert.match(P.note(), /Stripes detail needs the book to be 11/); assert.equal(P.st().shelves[0].books[4].height, 25);
  P.tap(e => e.dataset && e.dataset.detail === 'bar'); P.byId('bkHeight').value = '9'; P.byId('bkHeight').onchange();
  assert.equal(P.st().shelves[0].books[4].height, 9);
  P.tap(e => e.dataset && e.dataset.detail === 'stripes'); assert.match(P.note(), /Stripes needs a book 11 stitches tall/); assert.equal(P.st().shelves[0].books[4].detail, 'bar');
  P.byId('bkHeight').value = '7'; P.byId('bkHeight').onchange(); assert.match(P.note(), /Bar detail needs the book to be 8/); assert.equal(P.st().shelves[0].books[4].height, 9);
  // saved and back after a reload
  const P2 = page(P.storage); assert.equal(P2.st().shelves[0].books[4].detail, 'bar');
  P.tap(e => e.id === 'bkDetailRemove'); assert.equal(P.st().shelves[0].books[4].detail, undefined);
  P.ids.get('shUndo').onclick({}); assert.equal(P.st().shelves[0].books[4].detail, 'bar');
});

test('a book too short for any detail is refused with the reason', () => {
  const P = withBooks(); P.byId('bkHeight').value = '6'; P.byId('bkHeight').onchange();
  P.tap(e => e.id === 'bkDetailAdd'); assert.match(P.note(), /Details need a book 8 stitches tall or more/); assert.equal(P.st().shelves[0].books[4].detail, undefined);
});

test('tapping the selected book again, or empty space, deselects it', () => {
  const P = withBooks(), cv = (function f(e) { if (e.tagName === 'CANVAS') return e; for (const c of e.children || []) { const r = f(c); if (r) return r; } })(P.ids.get('shelves').children[0]);
  const L = cv._layout, at = r => ({ clientX: (r + 0.5) / L.rows * cv.getBoundingClientRect().width });
  cv.onclick(at(L.books[1].x0)); assert.deepEqual(P.st().sel, { s: 0, b: 1 });
  const cv2 = (function f(e) { if (e.tagName === 'CANVAS') return e; for (const c of e.children || []) { const r = f(c); if (r) return r; } })(P.ids.get('shelves').children[0]);
  cv2.onclick(at(L.books[1].x0)); assert.equal(P.st().sel, null, 'second tap deselects'); assert.equal(P.byId('bookBox'), null);
  const cv3 = (function f(e) { if (e.tagName === 'CANVAS') return e; for (const c of e.children || []) { const r = f(c); if (r) return r; } })(P.ids.get('shelves').children[0]);
  cv3.onclick(at(L.books[2].x0)); assert.deepEqual(P.st().sel, { s: 0, b: 2 });
  const cv4 = (function f(e) { if (e.tagName === 'CANVAS') return e; for (const c of e.children || []) { const r = f(c); if (r) return r; } })(P.ids.get('shelves').children[0]);
  cv4.onclick(at(L.rows - 2)); assert.equal(P.st().sel, null, 'tapping empty space deselects');
});

test('the selected book gets a thin outline drawn just outside it, not over it', () => {
  const P = page(), calls = [], make = P.ctx.document.createElement;
  P.ctx.document.createElement = t => { const e = make(t); if (t === 'canvas') e.getContext = () => new Proxy({}, { get: (o, k) => (k in o ? o[k] : (...a) => calls.push([k, o.strokeStyle, o.lineWidth, ...a])), set: (o, k, v) => (o[k] = v, true) }); return e; };
  const card = () => P.ids.get('shelves').children[0], cvOf = () => (function f(e) { if (e.tagName === 'CANVAS') return e; for (const c of e.children || []) { const r = f(c); if (r) return r; } })(card());
  (function f(e) { if (e.className === 'addBook') return e.onclick({}); for (const c of e.children || []) f(c); })(card());
  P.B.state.sel = null; P.B.show(); calls.length = 0;
  const cv = cvOf(), L = cv._layout, w = parseFloat(cv.style.width);
  cv.onclick({ clientX: (L.books[0].x0 + 1) / L.rows * w });
  const s = calls.filter(c => c[0] === 'strokeRect'); assert.equal(s.length, 1, 'one outline');
  const [, color, lw, x, y, rw] = s[0], cv2 = cvOf(), sx = cv2.width / L.rows, book = P.B.layout(0).books[0];
  assert.equal(color, '#ffffff', 'white on the dark background');
  assert.ok(x + lw / 2 <= book.x0 * sx + 1e-9 && x + rw - lw / 2 >= book.x1 * sx - 1e-9, 'the line sits outside the book');
  calls.length = 0; cvOf().onclick({ clientX: (L.books[0].x0 + 1) / L.rows * w });
  assert.equal(calls.filter(c => c[0] === 'strokeRect').length, 0, 'deselected: no outline');
});
console.log(`\n${checks} bookshelf tab checks passed`);
