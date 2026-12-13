/* Bookshelf Builder, part 1: shelf rules. Works in browser and Node; needs engine.js (Mosaic) loaded first.
   A shelf is one panel, crocheted turned on its side. Rows run along the shelf (row 1 at the shelf's left end),
   and the stitches across a row run up from the shelf bottom. In the chart the shelf bottom is the RIGHT edge
   (stitch 1 of each row); turn the finished panel a quarter turn clockwise to stand the books up.
   Each book is a band of rows: B rows in its genre color, A rows in the background, 1 sc background row
   between books. Books must start and end on a B row, so they are 5, 7 or 9 rows wide.
   This file never changes a shelf to make it work: it says what can't be crocheted and why. */
(function (root) {
  'use strict';
  const Mosaic = root.Mosaic || (typeof require !== 'undefined' ? require('./engine.js') : null);

  /* default genre colors, from Samantha's legend (sampled from her picture) */
  const GENRES = [
    { name: 'Horror', hex: '#b24435' }, { name: 'Mystery', hex: '#8449a7' }, { name: 'Sci-Fi', hex: '#3b6f9f' },
    { name: 'Fantasy', hex: '#387867' }, { name: 'Literary', hex: '#b29633' }, { name: 'Non-Fiction', hex: '#606d7c' },
    { name: 'Romance', hex: '#dda2be' }, { name: 'Campy', hex: '#e5d679' }, { name: 'Science', hex: '#8ab3d3' }];
  const WIDTHS = [5, 7, 9];   // real rows (her chart draws them as dc looks 4, 6, 8 wide)
  /* height = stitches across each row (same for every shelf, picked by the user); base = background stitches under
     the books; lead / tail = background rows before the first book / after the last; gap = rows between books */
  const DEFAULTS = { height: 32, background: '#ffffff', base: 1, lead: 1, tail: 1, gap: 1 };
  /* length (optional) = rows along the shelf, the same for every shelf. When it is set, whatever the books don't use
     becomes background rows after the last book (the tail), so it must leave an odd number of them. */

  const isHex = h => typeof h === 'string' && /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.test(h.trim());
  const normHex = h => { h = h.trim().toLowerCase(); if (!h.startsWith('#')) h = '#' + h; if (h.length === 4) h = '#' + h.slice(1).split('').map(c => c + c).join(''); return h; };
  const whole = v => Number.isInteger(v);
  const genreHex = (name, genres) => { const g = (genres || GENRES).find(x => x.name.toLowerCase() === String(name || '').toLowerCase()); return g ? g.hex : null; };
  const settings = shelf => Object.assign({ length: null }, DEFAULTS, ...['height', 'background', 'base', 'lead', 'tail', 'gap', 'length'].filter(k => shelf && shelf[k] != null).map(k => ({ [k]: shelf[k] })));

  /* rows used before the tail: lead, books and the gaps between them */
  const needRows = (shelf, s) => { const books = (shelf && shelf.books) || []; return s.lead + books.reduce((t, b) => t + (whole(b.width) ? b.width : 0), 0) + Math.max(0, books.length - 1) * s.gap; };
  const tailOf = (shelf, s) => (s.length == null ? s.tail : s.length - needRows(shelf, s));

  /* What can't be crocheted, in plain words. [] means the shelf can be built. */
  function problems(shelf) {
    const s = settings(shelf), out = [], books = (shelf && shelf.books) || [];
    const say = (msg, book) => out.push(book == null ? { msg } : { book, msg });
    if (!whole(s.height) || s.height < 2) say('The shelf height must be a whole number of stitches, 2 or more.');
    if (!isHex(s.background)) say('Pick a background color.');
    if (!whole(s.base) || s.base < 0) say('The background under the books must be 0 or more whole stitches.');
    else if (whole(s.height) && s.base >= s.height) say(`The background under the books (${s.base}) leaves no room for books on a shelf ${s.height} stitches tall.`);
    for (const [k, what] of [['lead', 'before the first book'], ['tail', 'after the last book'], ['gap', 'between books']])
      if (!(k === 'tail' && s.length != null) && (!whole(s[k]) || s[k] < 1 || s[k] % 2 === 0)) say(`Background rows ${what} must be an odd number (1, 3, 5…), so add or take them away in pairs. ${s[k]} would leave a dc with nothing to cover.`);
    if (s.length != null) {
      const need = needRows(shelf, s), tail = s.length - need;
      if (!whole(s.length) || s.length < 2) say('The shelf length must be a whole number of rows, 2 or more.');
      else if (books.length && tail < 1) say(`The books on this shelf need ${need + 1} rows, but the shelf is ${s.length} rows long.`);
      else if (books.length && tail % 2 === 0) say(`The shelf length (${s.length}) must be an odd number of rows, so the background after the last book is an odd number of rows.`);
    }
    const room = whole(s.height) && whole(s.base) ? s.height - s.base : null;
    books.forEach((b, i) => {
      const n = i + 1;
      if (!WIDTHS.includes(b.width)) say(`Book ${n} is ${b.width} rows wide. Books can be 5, 7 or 9 rows wide, so each book starts and ends on a genre-color row.`, i);
      if (!whole(b.height) || b.height < 1) say(`Book ${n} needs a height of 1 or more whole stitches.`, i);
      else if (room != null && b.height > room) say(`Book ${n} is ${b.height} stitches tall, but the shelf only has room for ${room} (${s.height} tall, ${s.base} under the books).`, i);
      const hex = b.hex != null ? b.hex : genreHex(b.genre, shelf.genres);
      if (!isHex(hex)) say(b.hex != null ? `Book ${n} has a color that isn't a color code.` : `Book ${n} needs a genre or a color.`, i);
    });
    return out;
  }

  /* Build the sideways chart. Returns { ok, problems } when the shelf can't be built (nothing else is made), or
     { ok: true, F, rows, plan, yarn, books, size } where F is the bottom-up 0/1 grid the engine uses (index 0 = row 1,
     column 0 = left edge of the chart) and rows / plan / yarn are in the same form as a saved piece. */
  function build(shelf) {
    const list = problems(shelf);
    if (list.length) return { ok: false, problems: list };
    const s = settings(shelf), books = shelf.books || [], W = s.height, F = [], placed = [];
    const bg = () => new Array(W).fill(0);
    for (let r = 0; r < s.lead; r++) F.push(bg());
    books.forEach((b, i) => {
      if (i) for (let r = 0; r < s.gap; r++) F.push(bg());
      const from = F.length + 1, hex = normHex(b.hex != null ? b.hex : genreHex(b.genre, shelf.genres));
      // stitches s.base+1 .. s.base+height counted from the shelf bottom (the chart's right edge) are the book
      for (let r = 0; r < b.width; r++) { const row = bg(); for (let k = 0; k < b.height; k++) row[W - 1 - s.base - k] = 1; F.push(row); }
      placed.push({ book: i, from, to: F.length, hex, genre: b.genre || null, width: b.width, height: b.height });
    });
    for (let r = 0, t = tailOf(shelf, s); r < t; r++) F.push(bg());
    const H = F.length;
    // B (genre yarn) changes color on each book's first row; A is the background all the way up
    const plan = { A: [{ row: 1, hex: normHex(s.background) }], B: [] };
    placed.forEach(p => { const row = plan.B.length ? p.from : 2; if (!plan.B.length || plan.B[plan.B.length - 1].hex !== p.hex) plan.B.push({ row, hex: p.hex }); });
    if (!plan.B.length) plan.B.push({ row: 2, hex: normHex(s.background) });
    // Self-check with the site's own stitch checker. The rules above should make this impossible to fail.
    const { X, bad } = Mosaic.check(F), sim = Mosaic.simulate(X);
    if (bad.length || JSON.stringify(sim) !== JSON.stringify(F)) return { ok: false, problems: [{ msg: `The stitch checker found ${bad.length || 1} spot${bad.length > 1 ? 's' : ''} that can't be crocheted. This is a builder mistake, not yours.` }] };
    const rows = F.slice().reverse().map(r => r.map(v => (v ? 'B' : 'A')).join(''));
    return { ok: true, problems: [], F, X, rows, plan, yarn: null, groups: [], books: placed, size: { rows: H, stitches: W } };
  }

  /* a piece for My pieces / Design, like the ones Combine saves */
  function toPiece(shelf, name) {
    const res = build(shelf); if (!res.ok) return null;
    return { name: name || 'Shelf', kind: 'chart', rows: res.rows, plan: res.plan, yarn: null, groups: [] };
  }

  root.MosaicShelf = { GENRES, WIDTHS, DEFAULTS, problems, build, toPiece, genreHex, needRows: shelf => needRows(shelf, settings(shelf)) };
  if (typeof module !== 'undefined') module.exports = root.MosaicShelf;
})(typeof window !== 'undefined' ? window : globalThis);
