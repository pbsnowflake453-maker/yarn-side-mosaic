/* Bookshelf Builder, part 1: shelf rules. Works in browser and Node; needs engine.js (Mosaic) loaded first.
   A shelf is one panel, crocheted turned on its side. Rows run along the shelf (row 1 at the shelf's left end),
   and the stitches across a row run up from the shelf bottom. In the chart the shelf bottom is the RIGHT edge
   (stitch 1 of each row); turn the finished panel a quarter turn clockwise to stand the books up.
   Each book is a band of rows: B rows in its genre color, A rows in the background, 1 sc background row
   between books. Books must start and end on a B row, so they are 5, 7 or 9 rows wide.
   Knick-knacks (one-color saved pieces, turned sideways) sit between books the same way.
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
  /* Book details (batch 6): small marks in the BACKGROUND color on a book's spine, so no extra strand is needed.
     Samantha chose background-color details only (Dec 13): a detail in its own color would need a carried strand.
     Cells are [j, k]: j = the book's row (0 = its first row, at the left standing up), k = stitch counted up from the
     book's bottom. A B row may show background only where the A rows on both sides show background too, so every
     inset shape starts on the book's row 2 (an A row) and ends on its second-to-last row. min = shortest book it fits. */
  const DETAILS = [
    { id: 'stripes', name: 'Stripes', min: 11, about: 'two thin stripes across the spine near the top and two near the bottom, one row in from each side' },
    { id: 'bar', name: 'Bar', min: 8, about: 'a long bar down the middle of the spine' },
    { id: 'blocks', name: 'Blocks', min: 10, about: 'a small block near the top and one near the bottom' },
    { id: 'label', name: 'Label', min: 9, about: 'one block near the top, like a spine label' },
    { id: 'lines', name: 'Lines', min: 8, about: 'two thin lines down the spine' }];
  const detailOf = id => DETAILS.find(d => d.id === id) || null;
  function detailCells(id, w, h) {
    const d = detailOf(id); if (!d || !whole(w) || !whole(h) || h < d.min) return null;
    const out = [], box = (j0, j1, k0, k1) => { for (let j = j0; j <= j1; j++) for (let k = k0; k <= k1; k++) out.push([j, k]); };
    if (id === 'stripes') for (const k of [2, 4, h - 5, h - 3]) box(1, w - 2, k, k);
    if (id === 'bar') { const a = Math.max(2, Math.round(h * 0.2)); box(1, w - 2, a, h - 1 - a); }
    if (id === 'blocks') { const t = Math.max(2, Math.round(h * 0.1)); box(1, w - 2, 2, 1 + t); box(1, w - 2, h - 2 - t, h - 3); }
    if (id === 'label') { const t = Math.max(3, Math.round(h * 0.18)); box(1, w - 2, h - 2 - t, h - 3); }
    if (id === 'lines') { const a = Math.max(2, Math.round(h * 0.15)); box(1, 1, a, h - 1 - a); box(w - 2, w - 2, a, h - 1 - a); }
    return out;
  }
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

  /* Knick-knacks: one-color pieces from My pieces, already turned sideways in Design. On a shelf a knick-knack is
     { kind: 'knick', name, hex, rows } where rows run along the shelf (first = its left end) and character k of a row
     is stitch k counted up from the top of the shelf's base ('1' = knick-knack color, '0' = background).
     Like a book it sits between background rows and must start and end on a B row.
     lift (optional, default 0) = background stitches under the knick-knack, so it can sit higher up the shelf
     instead of resting on the bottom. Lifting never changes whether it can be crocheted. */
  const isKnick = b => !!b && b.kind === 'knick';
  const label = (books, i) => { const b = books[i]; if (isKnick(b)) return `The knick-knack "${b.name || 'piece'}"`; let n = 0; for (let k = 0; k <= i; k++) if (!isKnick(books[k])) n++; return `Book ${n}`; };
  const knickGridOK = k => Array.isArray(k.rows) && k.rows.length > 0 && k.rows.every(r => typeof r === 'string' && r.length === k.rows[0].length && r.length > 0 && /^[01]+$/.test(r));
  /* the knick-knack on its own, between one background row on each side, through the site's stitch checker */
  function soloCheck(k) {
    const W = k.rows[0].length, F = [new Array(W).fill(0)];
    k.rows.forEach(r => F.push([...r].map(ch => +ch).reverse()));
    F.push(new Array(W).fill(0));
    return Mosaic.check(F).bad;
  }
  /* why a knick-knack can't go on a shelf ('' = it can), not counting the room on a particular shelf */
  function knickProblem(k) {
    const what = `"${(k && k.name) || 'This piece'}"`;
    if (!k || !knickGridOK(k)) return `${what} isn't a knick-knack the builder can read.`;
    if (!isHex(k.hex)) return `${what} needs a color.`;
    const n = k.rows.length;
    if (!k.rows[0].includes('1') || !k.rows[n - 1].includes('1')) return `${what} has empty background rows at its ends.`;
    if (n % 2 === 0) return `${what} is ${n} rows along the shelf. A knick-knack has to start and end on a B row, like a book, so it needs an odd number of rows.`;
    const bad = soloCheck(k);
    if (bad.length) return `${what} can't be crocheted sideways: ${bad.length} stitch${bad.length > 1 ? 'es' : ''} would need a dc that can't be worked. Open it in Design (turned sideways), tap Fix, and save it again.`;
    return '';
  }
  /* A saved piece (from My pieces) as a knick-knack. Returns { ok: true, item } or { ok: false, msg }.
     Nothing is changed to make a piece fit: it is used as saved, or refused with the reason. Empty background
     around the picture is left off. */
  function knickFromPiece(p) {
    const name = (p && p.name) || 'This piece', what = `"${name}"`;
    if (!p || !Array.isArray(p.rows) || !p.rows.length || p.rows.some(r => typeof r !== 'string' && !Array.isArray(r))) return { ok: false, msg: `${what} can't be read.` };
    const P = p.rows.slice().reverse().map(r => [...r]);   // bottom-up, index 0 = row 1
    const W = P[0].length;
    if (!W || P.some(r => r.length !== W)) return { ok: false, msg: `${what} can't be read.` };
    if (P.some(r => r.some(ch => ch === 'C' || ch === 'D'))) return { ok: false, msg: `${what} uses more than the A and B letters. Knick-knacks are one color for now.` };
    if (Array.isArray(p.groups) && p.groups.length) return { ok: false, msg: `${what} has leaning stitches, which can't go in a shelf panel. Take them out in Design and save it again.` };
    const ownY = r => (r % 2 ? 'A' : 'B');
    const yarnRow = Array.isArray(p.yarn) ? p.yarn.findIndex((y, i) => y && y !== ownY(i + 1)) : -1;
    if (yarnRow >= 0) return { ok: false, msg: `${what} has row ${yarnRow + 1} worked in the other yarn. Knick-knacks need the usual A and B rows; reset the yarn in Design and save it again.` };
    const colored = P.map(r => r.includes('B'));
    const a = colored.indexOf(true), b = colored.lastIndexOf(true);
    if (a < 0) return { ok: false, msg: `${what} has no colored squares, only background.` };
    if (a === 0) return { ok: false, msg: `${what}: the picture touches the bottom row of the piece (row 1). In a shelf panel the picture has to start on a B row, like a book. In Design, tap + 2 rows at the Bottom (under Rows & columns), then Fix, and save it again.` };
    if ((a + 1) % 2 || (b + 1) % 2) { const r = (a + 1) % 2 ? a + 1 : b + 1;
      return { ok: false, msg: `${what}: its ${r === a + 1 ? 'first' : 'last'} colored row is row ${r}, an A row. In a shelf panel the picture has to start and end on a B row, like a book.` }; }
    const plan = p.plan || {}, Bs = Array.isArray(plan.B) && plan.B.length ? plan.B : [{ row: 2, hex: '#1a1a1a' }];
    const bAt = r => { let h = Bs[0].hex; for (const e of Bs) if (e.row <= r) h = e.hex; return h; };
    const hexes = new Set(); for (let r = a + 1; r <= b + 1; r++) hexes.add(String(bAt(r)).toLowerCase());
    if (hexes.size > 1) return { ok: false, msg: `${what} changes color partway (${hexes.size} colors). Knick-knacks are one color for now.` };
    let lo = W, hi = -1;   // chart columns with color; the chart's right edge is the bottom of the knick-knack
    for (let i = a; i <= b; i++) P[i].forEach((ch, c) => { if (ch === 'B') { lo = Math.min(lo, c); hi = Math.max(hi, c); } });
    const H = hi - lo + 1, rows = [];
    for (let i = a; i <= b; i++) { let s = ''; for (let k = 0; k < H; k++) s += P[i][hi - k] === 'B' ? '1' : '0'; rows.push(s); }
    const hex = [...hexes][0], item = { kind: 'knick', name, hex: isHex(hex) ? normHex(hex) : '#1a1a1a', rows, width: rows.length, height: H };
    const why = knickProblem(item);
    return why ? { ok: false, msg: why } : { ok: true, item };
  }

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
      const n = label(books, i);
      if (isKnick(b)) {
        const why = knickProblem(b);
        if (why) return say(why, i);
        if (b.width !== b.rows.length || b.height !== b.rows[0].length) return say(`${n} has the wrong size saved with it.`, i);
        const lift = b.lift == null ? 0 : b.lift;
        if (!whole(lift) || lift < 0) return say(`${n} needs a whole number of stitches under it (0 or more).`, i);
        if (room != null && b.height > room) say(`${n} is ${b.height} stitches tall, but the shelf only has room for ${room} (${s.height} tall, ${s.base} under the books).`, i);
        else if (room != null && lift + b.height > room) say(`${n} is raised ${lift} stitch${lift === 1 ? '' : 'es'}, so its top would be past the top of the shelf. Lower it ${lift + b.height - room} or make the shelf taller.`, i);
        return;
      }
      if (!WIDTHS.includes(b.width)) say(`${n} is ${b.width} rows wide. Books can be 5, 7 or 9 rows wide, so each book starts and ends on a genre-color row.`, i);
      if (!whole(b.height) || b.height < 1) say(`${n} needs a height of 1 or more whole stitches.`, i);
      else if (room != null && b.height > room) say(`${n} is ${b.height} stitches tall, but the shelf only has room for ${room} (${s.height} tall, ${s.base} under the books).`, i);
      if (b.detail != null) { const d = detailOf(b.detail);
        if (!d) say(`${n} has a detail the builder doesn't know.`, i);
        else if (whole(b.height) && b.height < d.min) say(`${n} is ${b.height} stitches tall, too short for its ${d.name} detail (it needs ${d.min} or more). Make the book taller, or change or remove the detail.`, i); }
      const hex = b.hex != null ? b.hex : genreHex(b.genre, shelf.genres);
      if (!isHex(hex)) say(b.hex != null ? `${n} has a color that isn't a color code.` : `${n} needs a genre or a color.`, i);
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
      if (isKnick(b)) { const up = s.base + (b.lift || 0); b.rows.forEach(line => { const row = bg(); for (let k = 0; k < line.length; k++) if (line[k] === '1') row[W - 1 - up - k] = 1; F.push(row); }); }
      else { const at = F.length;
        for (let r = 0; r < b.width; r++) { const row = bg(); for (let k = 0; k < b.height; k++) row[W - 1 - s.base - k] = 1; F.push(row); }
        if (b.detail != null) detailCells(b.detail, b.width, b.height).forEach(([j, k]) => { F[at + j][W - 1 - s.base - k] = 0; }); }
      placed.push({ detail: !isKnick(b) && b.detail != null ? b.detail : null, book: i, kind: isKnick(b) ? 'knick' : 'book', name: isKnick(b) ? b.name : null, from, to: F.length, hex, genre: b.genre || null, width: b.width, height: b.height, lift: isKnick(b) ? (b.lift || 0) : 0 });
    });
    for (let r = 0, t = tailOf(shelf, s); r < t; r++) F.push(bg());
    const H = F.length;
    // B (genre yarn) changes color on each book's first row; A is the background all the way up
    const plan = { A: [{ row: 1, hex: normHex(s.background) }], B: [] };
    placed.forEach(p => { const row = plan.B.length ? p.from : 2; if (!plan.B.length || plan.B[plan.B.length - 1].hex !== p.hex) plan.B.push({ row, hex: p.hex }); });
    if (!plan.B.length) plan.B.push({ row: 2, hex: normHex(s.background) });
    // Self-check with the site's own stitch checker. The rules above should make this impossible to fail.
    const { X, bad } = Mosaic.check(F), sim = Mosaic.simulate(X);
    if (bad.length || JSON.stringify(sim) !== JSON.stringify(F)) {
      const hit = placed.filter(p => p.kind === 'knick' && bad.some(([r]) => r >= p.from - 1 && r <= p.to + 1));
      if (hit.length) return { ok: false, problems: hit.map(p => ({ book: p.book, msg: `${label(books, p.book)} can't be crocheted at this spot on the shelf.` })) };
      return { ok: false, problems: [{ msg: `The stitch checker found ${bad.length || 1} spot${bad.length > 1 ? 's' : ''} that can't be crocheted. This is a builder mistake, not yours.` }] };
    }
    const rows = F.slice().reverse().map(r => r.map(v => (v ? 'B' : 'A')).join(''));
    return { ok: true, problems: [], F, X, rows, plan, yarn: null, groups: [], books: placed, size: { rows: H, stitches: W } };
  }

  /* a piece for My pieces / Design, like the ones Combine saves */
  function toPiece(shelf, name) {
    const res = build(shelf); if (!res.ok) return null;
    return { name: name || 'Shelf', kind: 'chart', rows: res.rows, plan: res.plan, yarn: null, groups: [] };
  }

  root.MosaicShelf = { DETAILS, detailCells, detailOf, GENRES, WIDTHS, DEFAULTS, problems, build, toPiece, genreHex, isKnick, label, knickProblem, knickFromPiece, needRows: shelf => needRows(shelf, settings(shelf)) };
  if (typeof module !== 'undefined') module.exports = root.MosaicShelf;
})(typeof window !== 'undefined' ? window : globalThis);
