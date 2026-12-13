/* Bookshelf Builder, part 2: the Bookshelf tab. Needs engine.js and shelf.js (MosaicShelf) loaded first.
   Add, move, color and remove books on up to 6 shelves, with a live picture of each shelf standing up.
   Every shelf goes through shelf.js. The tab refuses a change that can't be crocheted and says why;
   it never changes a book or a shelf on its own. The bookshelf is saved in this browser only. */
(function (root) {
  'use strict';
  const S = root.MosaicShelf;
  const $ = id => document.getElementById(id);
  const KEY = 'yarnside.bookshelf.v1', MAX_SHELVES = 6, FIRST_WIDTH = 7, START_LENGTH = 121;
  const START_BG = '#2d2240';
  const clone = v => JSON.parse(JSON.stringify(v));
  const isHex = h => typeof h === 'string' && /^#[0-9a-f]{6}$/i.test(h);
  const inches = n => { const v = Math.round(n * 4 / 15 * 2) / 2; return (v % 1 ? `${Math.floor(v) || ''}½` : String(v)) + '"'; };

  const okLength = v => Number.isInteger(v) && v >= 3 && v % 2 === 1;
  const fresh = () => ({ height: S.DEFAULTS.height, length: START_LENGTH, background: START_BG, genres: clone(S.GENRES), shelves: [{ books: [] }, { books: [] }] });
  /* only keep what looks like a bookshelf; anything else starts fresh */
  function loadSaved() {
    try {
      const v = JSON.parse(localStorage.getItem(KEY));
      if (!v || !Array.isArray(v.shelves) || !v.shelves.length || !Number.isInteger(v.height) || !isHex(v.background)) return fresh();
      const genres = Array.isArray(v.genres) && v.genres.length === S.GENRES.length && v.genres.every(g => g && typeof g.name === 'string' && isHex(g.hex)) ? v.genres : clone(S.GENRES);
      const shelves = v.shelves.slice(0, MAX_SHELVES).map(s => ({ books: (Array.isArray(s && s.books) ? s.books : []).filter(b => b && typeof b === 'object')
        .map(b => ({ genre: String(b.genre || ''), width: b.width, height: b.height })) }));
      return { height: v.height, length: okLength(v.length) ? v.length : START_LENGTH, background: v.background, genres, shelves };
    } catch (e) { return fresh(); }
  }
  const st = Object.assign(loadSaved(), { sel: null, hist: [], msg: '' });
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ height: st.height, length: st.length, background: st.background, genres: st.genres, shelves: st.shelves })); } catch (e) { /* storage full or blocked: keep working */ } };
  /* every change goes through here: undo point, save, redraw */
  function change(fn, msg) {
    st.hist.push(JSON.stringify({ height: st.height, length: st.length, background: st.background, genres: st.genres, shelves: st.shelves, sel: st.sel }));
    if (st.hist.length > 60) st.hist.shift();
    fn(); st.msg = msg || ''; save(); render();
  }
  function undo() {
    if (!st.hist.length) return; const v = JSON.parse(st.hist.pop());
    Object.assign(st, v); st.msg = 'Undone.'; save(); render();
  }
  const refuse = msg => { st.msg = `<b class="warn">${msg}</b>`; render(); };

  /* ---------- the shelf as shelf.js sees it ---------- */
  const room = () => st.height - S.DEFAULTS.base;
  const shelfFor = i => ({ height: st.height, length: st.length, background: st.background, genres: st.genres, books: st.shelves[i].books.map(b => ({ genre: b.genre, width: b.width, height: b.height })) });
  const hexOf = b => S.genreHex(b.genre, st.genres) || '#999999';
  /* where each book sits along the shelf (0-based rows, end not included); matches shelf.js build() */
  function layout(i) {
    const d = S.DEFAULTS, books = st.shelves[i].books, out = []; let x = d.lead;
    books.forEach((b, k) => { if (k) x += d.gap; out.push({ x0: x, x1: x + b.width, h: b.height }); x += b.width; });
    return { books: out, rows: st.length };
  }
  /* rows the books on shelf i use, counting the one background row the shelf must end with */
  const used = i => S.needRows(shelfFor(i)) + 1;
  const free = i => st.length - used(i);
  const full = (i, rows) => `Shelf ${i + 1} has ${Math.max(0, free(i))} row${free(i) === 1 ? '' : 's'} free, and that needs ${rows}. Make the shelves longer, or make a book on it narrower.`;

  /* ---------- changes ---------- */
  const book = () => (st.sel ? st.shelves[st.sel.s].books[st.sel.b] : null);
  function addBook(s) {
    if (room() < 1) return refuse('The shelf is too short for books. Make it taller first.');
    const list = st.shelves[s].books, after = st.sel && st.sel.s === s ? st.sel.b : list.length - 1, prev = list[after];
    const gi = prev ? (st.genres.findIndex(g => g.name === prev.genre) + 1) % st.genres.length : list.length % st.genres.length;
    const gap = list.length ? S.DEFAULTS.gap : 0, want = prev ? prev.width : FIRST_WIDTH;
    const width = [want, ...S.WIDTHS.slice().reverse()].find(w => w <= want && gap + w <= free(s));   // the widest that still fits, never wider than asked
    if (!width) return refuse(full(s, `${gap + S.WIDTHS[0]} rows for even the narrowest book`));
    const nb = { genre: st.genres[gi].name, width, height: prev ? prev.height : Math.max(1, Math.round(room() * 0.8)) };
    change(() => { list.splice(after + 1, 0, nb); st.sel = { s, b: after + 1 }; }, `Added book ${after + 2} to shelf ${s + 1}.`);
  }
  function setBook(key, value) {
    const b = book(); if (!b || b[key] === value) return;
    if (key === 'width' && !S.WIDTHS.includes(value)) return refuse('Books can be 5, 7 or 9 rows wide.');
    if (key === 'width' && value > b.width && value - b.width > free(st.sel.s)) return refuse(full(st.sel.s, `${value - b.width} more rows to make this book ${value} wide`));
    if (key === 'height') {
      if (!Number.isInteger(value) || value < 1) return refuse('A book needs to be 1 stitch tall or more.');
      if (value > room()) return refuse(`This shelf has room for books up to ${room()} stitches tall (${st.height} tall, ${S.DEFAULTS.base} under the books).`);
    }
    change(() => { b[key] = value; });
  }
  function moveBook(dir) {
    const { s, b } = st.sel, list = st.shelves[s].books, to = b + dir;
    if (to < 0 || to >= list.length) return;
    change(() => { [list[b], list[to]] = [list[to], list[b]]; st.sel = { s, b: to }; });
  }
  function moveShelf(dir) {
    const { s, b } = st.sel, to = s + dir; if (to < 0 || to >= st.shelves.length) return;
    const bk = st.shelves[s].books[b], rows = (st.shelves[to].books.length ? S.DEFAULTS.gap : 0) + bk.width;
    if (rows > free(to)) return refuse(full(to, `${rows} rows for this book`));
    change(() => { const [bk] = st.shelves[s].books.splice(b, 1); st.shelves[to].books.push(bk); st.sel = { s: to, b: st.shelves[to].books.length - 1 }; },
      `Moved it to the end of shelf ${to + 1}.`);
  }
  function removeBook() { const { s, b } = st.sel; change(() => { st.shelves[s].books.splice(b, 1); st.sel = null; }, 'Book removed. Tap Undo to bring it back.'); }
  function setHeight(v) {
    if (v === st.height) return;
    if (!Number.isInteger(v) || v < 2) return refuse('The shelf height must be a whole number of stitches, 2 or more.');
    const r = v - S.DEFAULTS.base; let tall = null;
    st.shelves.forEach((sh, s) => sh.books.forEach((b, k) => { if (b.height > r && (!tall || b.height > tall.h)) tall = { s, k, h: b.height }; }));
    if (tall) return refuse(`Book ${tall.k + 1} on shelf ${tall.s + 1} is ${tall.h} stitches tall, so the shelf needs to be at least ${tall.h + S.DEFAULTS.base}. Make that book shorter first.`);
    change(() => { st.height = v; });
  }

  function setLength(v) {
    if (v === st.length) return;
    if (!Number.isInteger(v) || v < 3) return refuse('The shelf length must be a whole number of rows, 3 or more.');
    if (v % 2 === 0) return refuse(`The shelf length has to be an odd number of rows, so the background after the last book comes out right. Try ${v - 1} or ${v + 1}.`);
    let most = null; st.shelves.forEach((sh, i) => { const u = used(i); if (sh.books.length && u > v && (!most || u > most.u)) most = { i, u }; });
    if (most) return refuse(`The books on shelf ${most.i + 1} need ${most.u} rows, so the shelves need to be at least that long. Take a book off or make one narrower first.`);
    change(() => { st.length = v; });
  }

  /* ---------- drawing ---------- */
  function cellSize() {
    const wrap = $('shelves'), avail = Math.max(240, (wrap && wrap.clientWidth) || 360) - 24;   // the shelf card's padding
    return Math.max(2, Math.min(12, avail / st.length));
  }
  /* the shelf standing up: row 1 at the left, the shelf bottom at the bottom (the chart turned a quarter turn clockwise) */
  function drawShelf(cv, i, cell, problemBooks) {
    const L = layout(i), H = st.height, base = S.DEFAULTS.base, dpr = Math.min(3, root.devicePixelRatio || 1);
    const cssW = Math.round(L.rows * cell), cssH = Math.round(H * cell);
    cv.width = Math.round(cssW * dpr); cv.height = Math.round(cssH * dpr); cv.style.width = cssW + 'px'; cv.style.height = cssH + 'px';
    const g = cv.getContext('2d'), sx = cv.width / L.rows, sy = cv.height / H;
    g.fillStyle = st.background; g.fillRect(0, 0, cv.width, cv.height);
    const res = S.build(shelfFor(i));
    if (res.ok) {   // what will actually be crocheted
      res.F.forEach((row, r) => { const hx = (res.books.find(b => r + 1 >= b.from && r + 1 <= b.to) || {}).hex;
        for (let k = 0; k < H; k++) if (row[H - 1 - k]) { g.fillStyle = hx; g.fillRect(Math.floor(r * sx), Math.floor((H - 1 - k) * sy), Math.ceil(sx), Math.ceil(sy)); } });
    } else st.shelves[i].books.forEach((b, k) => { const p = L.books[k], top = Math.max(0, H - base - b.height);
      g.fillStyle = hexOf(b); g.fillRect(p.x0 * sx, top * sy, b.width * sx, (H - base - top) * sy); });
    const box = (k, color, w) => { const p = L.books[k], b = st.shelves[i].books[k], top = Math.max(0, H - base - b.height);
      g.lineWidth = w * dpr; g.strokeStyle = color; g.strokeRect(p.x0 * sx + g.lineWidth / 2, top * sy + g.lineWidth / 2, b.width * sx - g.lineWidth, (H - base - top) * sy - g.lineWidth); };
    problemBooks.forEach(k => box(k, '#e0001b', 2));
    if (st.sel && st.sel.s === i && L.books[st.sel.b]) { box(st.sel.b, '#ffffff', 3); box(st.sel.b, '#125765', 1.5); }
    cv._layout = L;
  }
  function bookAt(cv, i, clientX) {
    const L = cv._layout, rect = cv.getBoundingClientRect(); if (!L || !L.books.length) return -1;
    const r = (clientX - rect.left) / rect.width * L.rows;
    let best = -1, dist = Infinity;
    L.books.forEach((p, k) => { const d = r < p.x0 ? p.x0 - r : r >= p.x1 ? r - p.x1 + 1 : 0; if (d < dist) { dist = d; best = k; } });
    return dist <= 2 ? best : -1;
  }

  /* ---------- the tab ---------- */
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const btn = (text, cls, fn, title) => { const b = el('button', cls || 'sec', text); b.type = 'button'; b.onclick = fn; if (title) b.title = title; return b; };
  const dot = hex => { const d = el('i', 'dot'); d.style.background = hex; return d; };

  function bookPanel() {
    const { s, b } = st.sel, bk = book(), list = st.shelves[s].books, box = el('div', 'bookBox'); box.id = 'bookBox';
    const head = el('div', 'row'); head.append(el('b', '', `Book ${b + 1} on shelf ${s + 1}`), btn('Done', 'sec', () => { st.sel = null; st.msg = ''; render(); }));
    const gRow = el('div', 'row genreRow'); gRow.append(el('span', 'small lab', 'Genre'));
    st.genres.forEach(g => { const x = btn(g.name, 'sec gbtn' + (g.name === bk.genre ? ' on' : ''), () => setBook('genre', g.name)); x.prepend(dot(g.hex)); x.dataset.genre = g.name; gRow.append(x); });
    const wRow = el('div', 'row'); wRow.append(el('span', 'small lab', 'Width'));
    S.WIDTHS.forEach(w => { const x = btn(`${w} rows`, 'sec' + (w === bk.width ? ' on' : ''), () => setBook('width', w)); x.dataset.width = w; wRow.append(x); });
    const hRow = el('div', 'row'); hRow.append(el('span', 'small lab', 'Height'));
    const minus = btn('−', 'sec', () => setBook('height', bk.height - 1), 'Shorter'), plus = btn('+', 'sec', () => setBook('height', bk.height + 1), 'Taller');
    minus.id = 'bkShorter'; plus.id = 'bkTaller'; minus.disabled = bk.height <= 1; plus.disabled = bk.height >= room();
    const inp = el('input'); inp.type = 'number'; inp.inputMode = 'numeric'; inp.min = 1; inp.max = room(); inp.value = bk.height; inp.id = 'bkHeight';
    inp.onchange = () => { const v = Number(inp.value); if (v !== bk.height) setBook('height', v); };
    hRow.append(minus, inp, plus, el('span', 'small', `stitches (up to ${room()})`));
    const mRow = el('div', 'row'); mRow.append(el('span', 'small lab', 'Move'));
    const l = btn('←', 'sec', () => moveBook(-1), 'Move left'), r = btn('→', 'sec', () => moveBook(1), 'Move right');
    const u = btn('↑ shelf', 'sec', () => moveShelf(-1), 'Move to the shelf above'), d = btn('↓ shelf', 'sec', () => moveShelf(1), 'Move to the shelf below');
    l.id = 'bkLeft'; r.id = 'bkRight'; u.id = 'bkUp'; d.id = 'bkDown';
    l.disabled = b === 0; r.disabled = b === list.length - 1; u.disabled = s === 0; d.disabled = s === st.shelves.length - 1;
    mRow.append(l, r, u, d);
    const xRow = el('div', 'row'); const rm = btn('Remove book', 'sec', removeBook); rm.id = 'bkRemove'; xRow.append(rm);
    box.append(head, gRow, wRow, hRow, mRow, xRow);
    return box;
  }

  function render() {
    const wrap = $('shelves'); if (!wrap) return;
    $('shH').value = st.height; $('shL').value = st.length; $('shBg').value = st.background; $('shUndo').disabled = !st.hist.length;
    $('shNote').innerHTML = st.msg;
    const cell = cellSize();
    $('shSize').textContent = `Every shelf: ${st.length} rows long × ${st.height} stitches tall, about ${inches(st.length)} × ${inches(st.height)} before the border.`;
    wrap.textContent = '';
    st.shelves.forEach((sh, i) => {
      const L = layout(i), probs = S.problems(shelfFor(i)), card = el('div', 'shelfCard'); card.dataset.shelf = i;
      const n = sh.books.length;
      card.append(el('div', 'small shelfInfo', `Shelf ${i + 1} · ${n} book${n === 1 ? '' : 's'} · ${Math.max(0, free(i))} row${free(i) === 1 ? '' : 's'} free`));
      const pic = el('div', 'shelfPic'), cv = el('canvas'); cv.setAttribute('aria-label', `Picture of shelf ${i + 1}`);
      drawShelf(cv, i, cell, [...new Set(probs.filter(p => p.book != null).map(p => p.book))]);
      cv.onclick = e => { const k = bookAt(cv, i, e.clientX); if (k < 0) return; st.sel = { s: i, b: k }; st.msg = ''; render(); };
      pic.append(cv); card.append(pic);
      if (!n) card.append(el('p', 'small', 'No books yet. Tap Add book.'));
      probs.forEach(p => card.append(el('p', 'small warn', p.msg)));
      const row = el('div', 'row'); const add = btn('Add book', '', () => addBook(i)); add.className = 'addBook';
      row.append(add);
      if (st.shelves.length > 1) row.append(btn('Remove shelf', 'sec', () => change(() => { st.shelves.splice(i, 1); st.sel = null; }, `Shelf ${i + 1} removed. Tap Undo to bring it back.`)));
      card.append(row);
      if (st.sel && st.sel.s === i && book()) card.append(bookPanel());
      wrap.append(card);
    });
    $('shAddShelf').disabled = st.shelves.length >= MAX_SHELVES;
    const gl = $('shGenres'); gl.textContent = '';
    st.genres.forEach((g, k) => { const lab = el('label', 'small hexLab genreLab'), inp = el('input'); inp.type = 'color'; inp.value = g.hex; inp.dataset.genre = g.name;
      inp.onchange = () => { if (isHex(inp.value) && inp.value !== g.hex) change(() => { st.genres[k].hex = inp.value.toLowerCase(); }); };
      lab.append(inp, document.createTextNode(g.name)); gl.append(lab); });
  }

  function init() {
    if (!$('shelves')) return;
    $('shUndo').onclick = undo;
    $('shTaller').onclick = () => setHeight(st.height + 1);
    $('shShorter').onclick = () => setHeight(st.height - 1);
    $('shH').onchange = () => setHeight(Number($('shH').value));
    $('shLonger').onclick = () => setLength(st.length + 2);
    $('shShorterL').onclick = () => setLength(st.length - 2);
    $('shL').onchange = () => setLength(Number($('shL').value));
    $('shBg').onchange = () => { const v = $('shBg').value.toLowerCase(); if (isHex(v) && v !== st.background) change(() => { st.background = v; }); };
    $('shAddShelf').onclick = () => { if (st.shelves.length >= MAX_SHELVES) return refuse(`A bookshelf can have up to ${MAX_SHELVES} shelves.`); change(() => { st.shelves.push({ books: [] }); st.sel = null; }, `Added shelf ${st.shelves.length + 1}.`); };
    $('shResetGenres').onclick = () => { if (JSON.stringify(st.genres) !== JSON.stringify(S.GENRES)) change(() => { st.genres = clone(S.GENRES); }, 'Genre colors are back to the starting colors.'); };
    let t = null; root.addEventListener('resize', () => { clearTimeout(t); t = setTimeout(() => { if (!$('bookshelfView').hidden) render(); }, 150); });
  }

  root.MosaicBookshelf = { show: render, state: st, layout, shelfFor, free };
  if (typeof document !== 'undefined') init();
})(typeof window !== 'undefined' ? window : globalThis);
