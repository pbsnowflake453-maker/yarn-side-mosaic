/* Bookshelf Builder shelf rules. Run from any directory: node tests/test_shelf.js. No packages needed. */
const assert = require('node:assert/strict');
const M = require('../site/engine.js');
const S = require('../site/shelf.js');
let checks = 0;
function test(name, fn) { fn(); checks++; console.log('PASS', name); }
const plain = v => JSON.parse(JSON.stringify(v));
const sample = () => ({ height: 32, background: '#2d2240', books: [
  { width: 5, height: 24, genre: 'Horror' }, { width: 7, height: 28, genre: 'Fantasy' }, { width: 9, height: 20, genre: 'Romance' },
  { width: 5, height: 30, genre: 'Sci-Fi' }, { width: 7, height: 22, hex: '#123456' }] });

test('a shelf of 5, 7 and 9 row books builds and passes the stitch checker', () => {
  const r = S.build(sample());
  assert.equal(r.ok, true, JSON.stringify(r.problems));
  assert.equal(r.size.stitches, 32);
  assert.equal(r.size.rows, 1 + 5 + 1 + 7 + 1 + 9 + 1 + 5 + 1 + 7 + 1);
  assert.deepEqual(M.check(r.F).bad, []);
  assert.deepEqual(M.simulate(M.check(r.F).X), r.F, 'what gets crocheted is the shelf as drawn');
});

test('every book starts and ends on a genre (B) row, with one background row between books', () => {
  const r = S.build(sample());
  r.books.forEach((b, i) => {
    assert.equal(b.from % 2, 0, `book ${i + 1} starts on an even row`); assert.equal(b.to % 2, 0, `book ${i + 1} ends on an even row`);
    if (i) assert.equal(b.from - r.books[i - 1].to, 2, 'one gap row');
  });
  assert.equal(r.F[r.F.length - 1].every(v => v === 0), true, 'top row is background');
});

test('books stand on the shelf bottom (chart right edge) with one background stitch under them', () => {
  const r = S.build(sample()), b = r.books[0], row = r.F[b.from - 1];
  assert.equal(row[31], 0, 'background under the book');
  assert.equal(row.slice(31 - 24, 31).every(v => v === 1), true, 'book is 24 stitches tall');
  assert.equal(row.slice(0, 31 - 24).every(v => v === 0), true, 'background above the book');
});

test('genre colors go on the B yarn, changing on each book\'s first row; background is A', () => {
  const r = S.build(sample());
  assert.deepEqual(r.plan.A, [{ row: 1, hex: '#2d2240' }]);
  assert.deepEqual(r.plan.B.map(e => e.row), r.books.map((b, i) => (i ? b.from : 2)));
  assert.deepEqual(r.plan.B.map(e => e.hex), ['#b24435', '#387867', '#dda2be', '#3b6f9f', '#123456']);
});

test('even book widths are refused with a reason, and really would fail the checker', () => {
  for (const w of [4, 6, 8, 3, 11]) {
    const sh = sample(); sh.books[1].width = w; const r = S.build(sh);
    assert.equal(r.ok, false); assert.equal(r.F, undefined, 'no chart is made');
    assert.match(r.problems[0].msg, new RegExp(`Book 2 is ${w} rows wide`));
  }
  // the same band of rows, built by hand, is unworkable: a book can't end on a background row
  const F = [Array(8).fill(0)]; for (let r = 0; r < 6; r++) F.push([0, 0, 0, 1, 1, 1, 1, 0]); F.push(Array(8).fill(0));
  assert.ok(M.check(F).bad.length > 0);
});

test('background rows before, between and after books must change in pairs', () => {
  for (const k of ['lead', 'tail', 'gap']) {
    const sh = Object.assign(sample(), { [k]: 2 }); const r = S.build(sh);
    assert.equal(r.ok, false); assert.match(r.problems[0].msg, /odd number/);
    assert.equal(S.build(Object.assign(sample(), { [k]: 3 })).ok, true, `${k} of 3 works`);
  }
});

test('books taller than the shelf, missing colors and bad sizes are refused', () => {
  const sh = sample(); sh.books[0].height = 32; sh.books[2].genre = 'Westerns'; sh.books[3].height = 0;
  const msgs = S.build(sh).problems.map(p => p.msg).join('\n');
  assert.match(msgs, /Book 1 is 32 stitches tall, but the shelf only has room for 31/);
  assert.match(msgs, /Book 3 needs a genre or a color/);
  assert.match(msgs, /Book 4 needs a height/);
  assert.equal(S.build(Object.assign(sample(), { background: '' })).ok, false);
  assert.equal(S.build(Object.assign(sample(), { height: 31.5 })).ok, false);
  const t = sample(); t.books[0].height = 31; assert.equal(S.build(t).ok, true, 'a book may fill the shelf up to the top');
});

test('the user picks the height; base 0 lets books sit right on the edge', () => {
  const r = S.build(Object.assign(sample(), { height: 40 })); assert.equal(r.ok, true); assert.equal(r.size.stitches, 40);
  const z = S.build(Object.assign(sample(), { base: 0 })); assert.equal(z.ok, true); assert.equal(z.F[z.books[0].from - 1][31], 1);
});

test('building never changes the shelf it was given', () => {
  const sh = sample(), before = plain(sh); S.build(sh); S.build(Object.assign(sh, {})); assert.deepEqual(plain(sh), before);
  const bad = sample(); bad.books[0].width = 6; const b0 = plain(bad); S.build(bad); assert.deepEqual(plain(bad), b0);
});

test('a shelf becomes a piece in the same form My pieces uses (top row first)', () => {
  const p = S.toPiece(sample(), 'Top shelf'), r = S.build(sample());
  assert.equal(p.kind, 'chart'); assert.equal(p.rows.length, r.size.rows); assert.equal(p.rows[0].length, 32);
  assert.equal(p.rows[p.rows.length - 1], 'A'.repeat(32), 'last string is row 1');
  assert.equal(p.rows[p.rows.length - 2], 'A'.repeat(7) + 'B'.repeat(24) + 'A', 'row 2: first book');
  assert.equal(S.toPiece(Object.assign(sample(), { gap: 2 })), null);
});

test('random valid shelves always pass the checker', () => {
  let seed = 7; const rnd = n => ((seed = (seed * 1103515245 + 12345) >>> 0) % n);
  for (let t = 0; t < 300; t++) {
    const height = 6 + rnd(40), base = rnd(3), books = [];
    for (let k = rnd(14); k >= 0; k--) books.push({ width: S.WIDTHS[rnd(3)], height: 1 + rnd(height - base), genre: S.GENRES[rnd(9)].name });
    const r = S.build({ height, base, background: '#ffffff', books, lead: 1 + 2 * rnd(2), tail: 1 + 2 * rnd(2) });
    assert.equal(r.ok, true, JSON.stringify(r.problems)); assert.deepEqual(M.check(r.F).bad, []);
  }
});

test('opened in the Design editor: no problem squares, and every square crochets in its book or background color', () => {
  const app = require('./app_harness.js'), a = app(), sh = sample(), p = S.toPiece(sh), r = S.build(sh);
  a.window.MosaicApp.openDesign(p.rows, p.plan, [], 'Shelf', null); const d = a.derive();
  assert.equal(d.n, 0, 'no red squares');
  const rgb = h => [1, 3, 5].map(i => parseInt(h.substr(i, 2), 16));
  r.F.forEach((row, i) => row.forEach((v, c) => {
    const book = r.books.find(b => i + 1 >= b.from && i + 1 <= b.to), want = v ? rgb(book.hex) : rgb('#2d2240');
    assert.deepEqual(plain(d.vis(i, c)), want, `row ${i + 1}, square ${c + 1}`);
  }));
});

test('with one shelf length, the space the books leave is odd background rows; too long or even is refused', () => {
  const sh = Object.assign(sample(), { length: 61 }), r = S.build(sh);
  assert.equal(r.ok, true, JSON.stringify(r.problems)); assert.equal(r.size.rows, 61);
  assert.equal(S.needRows(sh), 38); assert.ok(r.F.slice(38).every(row => row.every(v => v === 0)), 'rows 39 on are background');
  assert.deepEqual(M.check(r.F).bad, []);
  assert.match(S.problems(Object.assign(sample(), { length: 62 }))[0].msg, /must be an odd number of rows/);
  assert.match(S.problems(Object.assign(sample(), { length: 38 }))[0].msg, /need 39 rows, but the shelf is 38/);
  assert.equal(S.build({ height: 32, background: '#000000', books: [], length: 61 }).size.rows, 61, 'an empty shelf is all background');
});

const kp = (rowsBottomUp, extra = {}) => Object.assign({ name: 'K', rows: rowsBottomUp.slice().reverse(), plan: { B: [{ row: 2, hex: '#aa3300' }] } }, extra);
const CUPK = ['AAAAAA', 'ABBBBA', 'ABAABA', 'ABBBBA', 'AAAAAA'];
test('a one-color saved piece becomes a knick-knack, as saved, with the empty edges left off', () => {
  const r = S.knickFromPiece(kp(CUPK)); assert.equal(r.ok, true, r.msg);
  assert.deepEqual(plain(r.item), { kind: 'knick', name: 'K', hex: '#aa3300', rows: ['1111', '1001', '1111'], width: 3, height: 4 });
  const b = S.build({ height: 12, length: 21, background: '#000000', books: [{ genre: 'Horror', width: 5, height: 8 }, r.item, { genre: 'Mystery', width: 7, height: 10 }] });
  assert.equal(b.ok, true, JSON.stringify(b.problems)); assert.deepEqual(M.check(b.F).bad, []);
  assert.deepEqual(b.books.map(x => [x.kind, x.from, x.to]), [['book', 2, 6], ['knick', 8, 10], ['book', 12, 18]]);
});
test('pieces that can\'t be knick-knacks are refused with the reason, and nothing is changed', () => {
  const why = (rows, extra) => S.knickFromPiece(kp(rows, extra)).msg || '';
  assert.match(why(['AAAA', 'ABCA', 'AAAA']), /more than the A and B letters/);
  assert.match(why(CUPK, { groups: [[1, 1, 1]] }), /leaning stitches/);
  assert.match(why(CUPK, { yarn: ['B'] }), /row 1 worked in the other yarn/);
  assert.match(why(CUPK, { plan: { B: [{ row: 2, hex: '#aa3300' }, { row: 4, hex: '#00ff00' }] } }), /changes color partway \(2 colors\)/);
  assert.match(why(['ABBA', 'ABBA', 'AAAA']), /touches the bottom row of the piece \(row 1\).*\+ 2 rows at the Bottom/);
  assert.match(why(['AAAA', 'ABBA', 'ABBA']), /last colored row is row 3, an A row/);
  assert.match(why(['AAAA', 'ABBA', 'BAAB', 'ABBA', 'AAAA']), /can't be crocheted sideways/);
  assert.match(why(['AAAA', 'AAAA']), /no colored squares/);
  const p = kp(CUPK), copy = JSON.stringify(p); S.knickFromPiece(p); assert.equal(JSON.stringify(p), copy, 'the saved piece is untouched');
});
test('a raised knick-knack sits higher up the shelf; too high is refused and nothing is changed', () => {
  const k = { kind: 'knick', name: 'Cup', hex: '#aa3300', rows: ['1111', '1001', '1111'], width: 3, height: 4 };
  const sh = lift => ({ height: 12, background: '#ffffff', books: [{ genre: 'Horror', width: 5, height: 3 }, Object.assign({}, k, { lift })] });
  for (let lift = 0; lift <= 7; lift++) { const r = S.build(sh(lift)); assert.equal(r.ok, true, `lift ${lift}`); assert.equal(M.check(r.F).bad.length, 0);
    const row = r.F[r.books[1].from - 1]; assert.equal(row[11 - 1 - lift], 1, `bottom of the cup is ${lift} up`); if (lift) assert.equal(row[10], 0); }
  const bad = sh(8), copy = JSON.stringify(bad), r = S.build(bad);
  assert.equal(r.ok, false); assert.match(r.problems[0].msg, /raised 8 stitches, so its top would be past the top of the shelf\. Lower it 1/);
  assert.equal(JSON.stringify(bad), copy);
  assert.match(S.problems(sh(-1))[0].msg, /whole number of stitches under it/);
});

test('book details are background squares, pass the stitch checker for every width and height, and are refused on short books', () => {
  for (const d of S.DETAILS) for (const w of S.WIDTHS) for (let h = 1; h <= 40; h++) {
    const sh = { height: 42, background: '#2d2240', books: [{ width: w, height: h, genre: 'Horror', detail: d.id }, { width: w, height: h, genre: 'Mystery', detail: d.id }] };
    const r = S.build(sh);
    if (h < d.min) { assert.equal(r.ok, false); assert.match(r.problems[0].msg, new RegExp(`too short for its ${d.name} detail`)); continue; }
    assert.equal(r.ok, true, `${d.id} ${w}x${h}`); assert.deepEqual(M.check(r.F).bad, []);
    assert.deepEqual(M.simulate(M.check(r.F).X), r.F, 'what gets crocheted is the shelf as drawn');
    const cells = S.detailCells(d.id, w, h), b = r.books[0];
    cells.forEach(([j, k]) => assert.equal(r.F[b.from - 1 + j][42 - 2 - k], 0, 'detail square is background'));
    assert.equal(r.plan.C, undefined, 'no extra strand');
    assert.ok(r.rows.every(x => /^[AB]+$/.test(x)), 'only A and B');
  }
  assert.match(S.problems({ books: [{ width: 7, height: 20, genre: 'Horror', detail: 'dots' }] })[0].msg, /detail the builder doesn't know/);
});
console.log(`${checks} shelf checks passed`);
