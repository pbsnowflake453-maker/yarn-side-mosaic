/* Design's Turn sideways button, and a turned piece going on a bookshelf shelf as a knick-knack.
   Run from any directory: node tests/test_turn_sideways.js. No packages needed. */
const assert = require('node:assert/strict');
const app = require('./app_harness.js');
let checks = 0;
function test(name, fn) { fn(); checks++; console.log('PASS', name); }
const top = a => JSON.parse(JSON.stringify(a.st.d.P.slice().reverse().map(r => r.join(''))));   // rows as seen, top first
const quiet = { log() {}, warn() {}, error() {} };

// a cup standing up (bottom row first): its opening is at the top
const CUP = ['AAAAAA', 'ABBBBA', 'ABBBBA', 'ABAABA', 'AAAAAA'];

test('Turn sideways turns the picture a quarter turn left, so its bottom is on the right edge', () => {
  const a = app({ logger: quiet }); a.open(CUP); a.click('dTurn');
  assert.deepEqual(top(a), ['AAAAA', 'ABBBA', 'AABBA', 'AABBA', 'ABBBA', 'AAAAA']);
  assert.equal(a.st.d.P.length, 6); assert.equal(a.st.d.P[0].length, 5);
  assert.match(a.ids.get('dNote').innerHTML, /quarter turn/); assert.match(a.ids.get('dNote').innerHTML, /nothing is fixed until you tap Fix/);
  ['dTurn', 'dTurn', 'dTurn'].forEach(id => a.click(id));
  assert.deepEqual(top(a), CUP.slice().reverse(), 'four turns bring it back');
});

test('Undo turns it back', () => {
  const a = app({ logger: quiet }); a.open(CUP); const before = top(a); a.click('dTurn'); a.click('dUndo');
  assert.deepEqual(top(a), before);
});

test('rows worked in the other yarn, or color changes partway up, stop the turn and nothing changes', () => {
  const a = app({ logger: quiet }); a.open(CUP, ['B', null, null, null, null]); const before = top(a); a.click('dTurn');
  assert.deepEqual(top(a), before); assert.match(a.ids.get('dNote').innerHTML, /Can't turn it yet.*Row 1 is worked in the other yarn/);
  const b = app({ logger: quiet }); b.open(CUP); b.st.plan.B.push({ row: 4, hex: '#00ff00' }); b.click('dTurn');
  assert.deepEqual(top(b), CUP.slice().reverse()); assert.match(b.ids.get('dNote').innerHTML, /B changes color partway up/);
});

test('leaning stitches come out when it turns, and the note says so', () => {
  const a = app({ logger: quiet }); a.open(['AAAAAA', 'ABBBBA', 'ABBBBA', 'ABBBBA', 'AAAAAA']);
  a.st.d.G[3][2] = 1; a.click('dTurn');
  assert.ok(a.st.d.G.every(r => r.every(v => !v))); assert.match(a.ids.get('dNote').innerHTML, /1 leaning group came out/);
});

test('a cup turned sideways needs Fix: the red squares are shown, and nothing is fixed on its own', () => {
  const a = app({ logger: quiet }); a.open(CUP); a.click('dTurn'); const before = top(a);
  assert.ok(a.derive().n > 0); assert.deepEqual(top(a), before);
});

// a shape that can be crocheted sideways as it is (bottom row first, turned): built standing up, then turned in Design
const SIDEWAYS = ['AAAAAA', 'ABBBBA', 'ABAABA', 'ABBBBA', 'AAAAAA'];
const standing = (() => { const Ht = SIDEWAYS.length, Wt = SIDEWAYS[0].length, out = [];
  for (let i = 0; i < Wt; i++) { let r = ''; for (let c = 0; c < Ht; c++) r += SIDEWAYS[c][Wt - 1 - i]; out.push(r); } return out; })();

test('a turned, saved piece goes on a shelf as a knick-knack without being changed', () => {
  const a = app({ logger: quiet }); a.open(standing); a.click('dTurn');
  assert.deepEqual(top(a), SIDEWAYS.slice().reverse());
  const D = a.derive(); assert.equal(D.n, 0, 'this shape can be crocheted sideways as it is');
  a.click('saveDesign');
  const lib = JSON.parse(a.storage.get('yarnside.pieces.v1')); assert.equal(lib.length, 1);
  const vmShelf = require('../site/shelf.js');
  const res = vmShelf.knickFromPiece(lib[0]); assert.equal(res.ok, true, res.msg);
  // standing up on the shelf it looks like the cup did before turning (empty edges left off)
  assert.deepEqual(res.item.rows, ['1111', '1001', '1111']);
  const shelf = vmShelf.build({ height: 10, length: 11, background: '#000000', books: [{ genre: 'Horror', width: 5, height: 6 }, res.item] });
  assert.equal(shelf.ok, true, JSON.stringify(shelf.problems));
});

console.log(`\n${checks} turn sideways checks passed`);
