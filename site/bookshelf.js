/* Bookshelf Builder, part 2: the Bookshelf tab. Needs engine.js and shelf.js (MosaicShelf) loaded first.
   Add, move, color and remove books on up to 6 shelves, with a live picture of each shelf standing up.
   Knick-knacks come from My pieces (one color, turned sideways in Design first) and sit between books.
   Open in Design sends one shelf's sideways chart to the Design tab, exactly as built.
   Every shelf goes through shelf.js. The tab refuses a change that can't be crocheted and says why;
   it never changes a book, a knick-knack or a shelf on its own. The bookshelf is saved in this browser only. */
(function (root) {
  'use strict';
  const S = root.MosaicShelf;
  const $ = id => document.getElementById(id);
  const KEY = 'yarnside.bookshelf.v1', MAX_SHELVES = 6, FIRST_WIDTH = 7, START_LENGTH = 121;
  const START_BG = '#2d2240', START_SHELF = '#6f4e37';   // shelf color (borders and joining) starts as a wood brown
  const clone = v => JSON.parse(JSON.stringify(v));
  const isHex = h => typeof h === 'string' && /^#[0-9a-f]{6}$/i.test(h);
  const inches = n => { const v = Math.round(n * 4 / 15 * 2) / 2; return (v % 1 ? `${Math.floor(v) || ''}½` : String(v)) + '"'; };

  const okLength = v => Number.isInteger(v) && v >= 3 && v % 2 === 1;
  /* a knick-knack as the tab keeps it: a copy of the grid, so changing or deleting the saved piece later leaves the shelf alone */
  const knick = b => ({ kind: 'knick', name: String(b.name || 'Knick-knack'), hex: String(b.hex || ''), rows: b.rows.slice(), width: b.rows.length, height: b.rows[0].length,
    ...(Number.isInteger(b.lift) && b.lift > 0 ? { lift: b.lift } : {}) });   // lift is left out while it rests on the shelf
  /* a book as the tab keeps it; detail (optional) is one of shelf.js DETAILS, in the background color */
  const bookCopy = b => ({ genre: String(b.genre || ''), width: b.width, height: b.height, ...(S.detailOf(b.detail) ? { detail: b.detail } : {}) });
  const top = b => b.height + (S.isKnick(b) ? b.lift || 0 : 0);   // stitches from the shelf's base up to the top of a book or knick-knack
  const fresh = () => ({ height: S.DEFAULTS.height, length: START_LENGTH, background: START_BG, shelfColor: START_SHELF, shelfName: '', pdfTitle: '', genres: clone(S.GENRES), shelves: [{ books: [] }, { books: [] }] });
  /* only keep what looks like a bookshelf; anything else starts fresh */
  function loadSaved() {
    try {
      const v = JSON.parse(localStorage.getItem(KEY));
      if (!v || !Array.isArray(v.shelves) || !v.shelves.length || !Number.isInteger(v.height) || !isHex(v.background)) return fresh();
      const genres = Array.isArray(v.genres) && v.genres.length === S.GENRES.length && v.genres.every(g => g && typeof g.name === 'string' && isHex(g.hex)) ? v.genres : clone(S.GENRES);
      const shelves = v.shelves.slice(0, MAX_SHELVES).map(s => ({ books: (Array.isArray(s && s.books) ? s.books : []).filter(b => b && typeof b === 'object')
        .filter(b => !S.isKnick(b) || (Array.isArray(b.rows) && b.rows.length && b.rows.every(r => typeof r === 'string')))
        .map(b => (S.isKnick(b) ? knick(b) : bookCopy(b))) }));
      return { height: v.height, length: okLength(v.length) ? v.length : START_LENGTH, background: v.background, shelfColor: isHex(v.shelfColor) ? v.shelfColor : START_SHELF,
        shelfName: typeof v.shelfName === 'string' ? v.shelfName.slice(0, 30) : '', pdfTitle: typeof v.pdfTitle === 'string' ? v.pdfTitle.slice(0, 60) : '', genres, shelves };
    } catch (e) { return fresh(); }
  }
  const st = Object.assign(loadSaved(), { sel: null, pick: null, hist: [], msg: '' });
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ height: st.height, length: st.length, background: st.background, shelfColor: st.shelfColor, shelfName: st.shelfName, pdfTitle: st.pdfTitle, genres: st.genres, shelves: st.shelves })); } catch (e) { /* storage full or blocked: keep working */ } };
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
  const shelfFor = i => ({ height: st.height, length: st.length, background: st.background, genres: st.genres, books: st.shelves[i].books.map(b => (S.isKnick(b) ? knick(b) : bookCopy(b))) });
  const hexOf = b => (S.isKnick(b) ? b.hex : S.genreHex(b.genre, st.genres)) || '#999999';
  const nameOf = (s, k) => S.label(st.shelves[s].books, k);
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
    const list = st.shelves[s].books, after = st.sel && st.sel.s === s ? st.sel.b : list.length - 1;
    const prev = list.slice(0, after + 1).reverse().find(b => !S.isKnick(b));   // the book before it (knick-knacks don't count)
    const gi = prev ? (st.genres.findIndex(g => g.name === prev.genre) + 1) % st.genres.length : list.length % st.genres.length;
    const gap = list.length ? S.DEFAULTS.gap : 0, want = prev ? prev.width : FIRST_WIDTH;
    const width = [want, ...S.WIDTHS.slice().reverse()].find(w => w <= want && gap + w <= free(s));   // the widest that still fits, never wider than asked
    if (!width) return refuse(full(s, `${gap + S.WIDTHS[0]} rows for even the narrowest book`));
    const nb = { genre: st.genres[gi].name, width, height: prev ? prev.height : Math.max(1, Math.round(room() * 0.8)) };
    change(() => { list.splice(after + 1, 0, nb); st.sel = { s, b: after + 1 }; st.pick = null; }, `Added ${nameOf(s, after + 1).toLowerCase()} to shelf ${s + 1}.`);
  }
  function setBook(key, value) {
    const b = book(); if (!b || b[key] === value) return;
    if (S.isKnick(b)) {
      if (key === 'hex') { if (!isHex(value)) return; return change(() => { b.hex = value.toLowerCase(); }); }
      if (key !== 'lift') return;
      if (!Number.isInteger(value) || value < 0) return refuse('It is already resting on the shelf.');
      if (value + b.height > room()) return refuse(`"${b.name}" is ${b.height} stitches tall, so on this shelf it can go up ${room() - b.height} at most. Make the shelves taller to raise it more.`);
      return change(() => { if (value) b.lift = value; else delete b.lift; }, value ? `Raised ${value} stitch${value === 1 ? '' : 'es'} above the shelf.` : 'Resting on the shelf.');
    }
    if (key === 'width' && !S.WIDTHS.includes(value)) return refuse('Books can be 5, 7 or 9 rows wide.');
    if (key === 'width' && value > b.width && value - b.width > free(st.sel.s)) return refuse(full(st.sel.s, `${value - b.width} more rows to make this book ${value} wide`));
    if (key === 'height') {
      if (!Number.isInteger(value) || value < 1) return refuse('A book needs to be 1 stitch tall or more.');
      if (value > room()) return refuse(`This shelf has room for books up to ${room()} stitches tall (${st.height} tall, ${S.DEFAULTS.base} under the books).`);
      const d = S.detailOf(b.detail); if (d && value < d.min) return refuse(`The ${d.name} detail needs the book to be ${d.min} stitches tall or more. Change or remove the detail first.`);
    }
    change(() => { b[key] = value; });
  }
  /* Details: tap Add detail and one is picked at random from the styles that fit the book; tap a style to change it.
     All are in the background color (no extra strand). A style that doesn't fit is refused with the reason. */
  function setDetail(id, rng) {
    const b = book(); if (!b || S.isKnick(b)) return;
    if (id === 'random') {
      const fits = S.DETAILS.filter(d => d.min <= b.height && d.id !== b.detail);
      if (!fits.length) return refuse(`This book is ${b.height} stitches tall. Details need a book ${Math.min(...S.DETAILS.map(d => d.min))} stitches tall or more.`);
      const d = fits[Math.floor((rng || Math.random)() * fits.length) % fits.length];
      return change(() => { b.detail = d.id; }, `Added ${d.about}, in the background color. Tap another style to change it.`);
    }
    if (id == null) return b.detail != null && change(() => { delete b.detail; }, 'Detail removed.');
    const d = S.detailOf(id); if (!d || id === b.detail) return;
    if (b.height < d.min) return refuse(`${d.name} needs a book ${d.min} stitches tall or more, and this one is ${b.height}.`);
    change(() => { b.detail = id; }, `${d.name}: ${d.about}.`);
  }
  function moveBook(dir) {
    const { s, b } = st.sel, list = st.shelves[s].books, to = b + dir;
    if (to < 0 || to >= list.length) return;
    change(() => { [list[b], list[to]] = [list[to], list[b]]; st.sel = { s, b: to }; });
  }
  function moveShelf(dir) {
    const { s, b } = st.sel, to = s + dir; if (to < 0 || to >= st.shelves.length) return;
    const bk = st.shelves[s].books[b], rows = (st.shelves[to].books.length ? S.DEFAULTS.gap : 0) + bk.width;
    if (rows > free(to)) return refuse(full(to, `${rows} rows for this ${S.isKnick(bk) ? 'knick-knack' : 'book'}`));
    change(() => { const [bk] = st.shelves[s].books.splice(b, 1); st.shelves[to].books.push(bk); st.sel = { s: to, b: st.shelves[to].books.length - 1 }; },
      `Moved it to the end of shelf ${to + 1}.`);
  }
  function removeBook() { const { s, b } = st.sel, k = S.isKnick(st.shelves[s].books[b]); change(() => { st.shelves[s].books.splice(b, 1); st.sel = null; }, `${k ? 'Knick-knack' : 'Book'} removed. Tap Undo to bring it back.`); }

  /* Randomize: random books fill the empty space at the end of every shelf. Books and knick-knacks already on the
     shelves stay exactly as they are. Each new book gets a random genre, a width that fits (5, 7 or 9 rows) and a
     height from 70% of the room up to the full room. One Undo takes them all back off. */
  function randomize(rng) {
    const rand = rng || Math.random, pick = a => a[Math.floor(rand() * a.length) % a.length];
    if (room() < 1) return refuse('The shelf is too short for books. Make it taller first.');
    const lo = Math.max(1, Math.ceil(room() * 0.7)), plan = st.shelves.map(() => []);
    st.shelves.forEach((sh, i) => {
      let left = free(i), n = sh.books.length;
      for (;;) { const gap = n ? S.DEFAULTS.gap : 0, fits = S.WIDTHS.filter(w => gap + w <= left); if (!fits.length) break;
        const w = pick(fits); plan[i].push({ genre: pick(st.genres).name, width: w, height: lo + Math.floor(rand() * (room() - lo + 1)) }); left -= gap + w; n++; }
    });
    const added = plan.reduce((t, p) => t + p.length, 0);
    if (!added) return refuse('Every shelf is full, so there is no empty space for more books. Make the shelves longer first.');
    change(() => { plan.forEach((p, i) => st.shelves[i].books.push(...p)); st.sel = null; st.pick = null; },
      `Added ${added} random book${added === 1 ? '' : 's'} in the empty space. Tap Undo to take ${added === 1 ? 'it' : 'them all'} back off.`);
  }

  /* ---------- knick-knacks from My pieces ---------- */
  const PIECES = 'yarnside.pieces.v1';
  function savedPieces() {
    const lib = root.MosaicCombine && root.MosaicCombine._st && root.MosaicCombine._st.lib;
    if (Array.isArray(lib)) return lib;
    try { const v = JSON.parse(localStorage.getItem(PIECES)); return Array.isArray(v) ? v : []; } catch (e) { return []; }
  }
  /* why piece p can't go on shelf s right now ('' = it can), and the knick-knack it would make */
  function tryPiece(p, s) {
    const res = S.knickFromPiece(p); if (!res.ok) return { msg: res.msg };
    const k = res.item, gap = st.shelves[s].books.length ? S.DEFAULTS.gap : 0;
    if (k.height > room()) return { item: k, msg: `"${k.name}" is ${k.height} stitches tall, and the shelves have room for ${room()}. Make the shelves taller first.` };
    if (gap + k.width > free(s)) return { item: k, msg: full(s, `${gap + k.width} rows for "${k.name}"`) };
    return { item: k, msg: '' };
  }
  function addKnick(s, p) {
    const t = tryPiece(p, s); if (t.msg) return refuse(t.msg);
    const list = st.shelves[s].books, after = st.sel && st.sel.s === s ? st.sel.b : list.length - 1;
    change(() => { list.splice(after + 1, 0, t.item); st.sel = { s, b: after + 1 }; st.pick = null; }, `Added the knick-knack "${t.item.name}" to shelf ${s + 1}.`);
  }
  function setHeight(v) {
    if (v === st.height) return;
    if (!Number.isInteger(v) || v < 2) return refuse('The shelf height must be a whole number of stitches, 2 or more.');
    const r = v - S.DEFAULTS.base; let tall = null;
    st.shelves.forEach((sh, s) => sh.books.forEach((b, k) => { if (top(b) > r && (!tall || top(b) > tall.h)) tall = { s, k, h: top(b) }; }));
    if (tall) { const kb = st.shelves[tall.s].books[tall.k], raised = S.isKnick(kb) && kb.lift;
      return refuse(`${nameOf(tall.s, tall.k)} on shelf ${tall.s + 1} ${raised ? 'reaches' : 'is'} ${tall.h} stitches ${raised ? 'up' : 'tall'}, so the shelf needs to be at least ${tall.h + S.DEFAULTS.base}. ${raised ? 'Lower it first.' : S.isKnick(kb) ? 'Take it off that shelf first.' : 'Make that book shorter first.'}`); }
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

  /* ---------- Open in Design ---------- */
  /* a small picture of the shelf standing up, kept with the design as its "Starting design" thumbnail */
  function shelfPicture(res) {
    try {
      const H = res.size.stitches, L = res.size.rows, c = 3, cv = document.createElement('canvas'); cv.width = L * c; cv.height = H * c;
      const g = cv.getContext('2d'); g.fillStyle = st.background; g.fillRect(0, 0, cv.width, cv.height);
      res.F.forEach((row, r) => { const hx = (res.books.find(b => r + 1 >= b.from && r + 1 <= b.to) || {}).hex;
        for (let k = 0; k < H; k++) if (row[H - 1 - k]) { g.fillStyle = hx; g.fillRect(r * c, (H - 1 - k) * c, c, c); } });
      const src = cv.toDataURL('image/png'); return typeof src === 'string' && src.startsWith('data:image/png') ? { src, label: 'Starting design' } : null;
    } catch (e) { return null; }
  }
  /* Shelf i goes into Design exactly as built: the sideways chart (shelf bottom = right edge, row 1 = the shelf's
     left end). Nothing is changed. A shelf that can't be crocheted isn't opened; the reason is shown instead. */
  function openInDesign(i) {
    if (!st.shelves[i].books.length) return refuse(`Shelf ${i + 1} has no books yet. Add a book first.`);
    const res = S.build(shelfFor(i));
    if (!res.ok) return refuse(`Shelf ${i + 1} can't be opened in Design yet: ${res.problems[0].msg}`);
    const app = root.MosaicApp; if (!app || !app.openDesign) return refuse("Design isn't ready yet. Try again in a moment.");
    const msg = `Opened shelf ${i + 1} from the Bookshelf. Nothing has been changed. It's on its side, like you crochet it: row 1 is the shelf's left end and the right edge is the shelf bottom. Changes you make here don't go back to the Bookshelf.`;
    const opened = app.openDesign(res.rows, res.plan, [], msg, null, shelfPicture(res), `Shelf ${i + 1}`);
    if (opened === false) { st.msg = 'Nothing was opened. Your design in Design is still there.'; render(); }
  }

  /* ---------- Bookshelf PDF ---------- */
  /* Everything the PDF needs, from shelf.js exactly as built. Returns { ok: false, msg } when a shelf is empty or
     can't be crocheted: nothing is changed to make it work, the reason is shown instead. */
  function pdfData() {
    const empty = st.shelves.findIndex(sh => !sh.books.length);
    if (empty >= 0) return { ok: false, msg: `Shelf ${empty + 1} has no books yet. Add books to it, or remove that shelf, then make the PDF.` };
    const shelves = [];
    for (let i = 0; i < st.shelves.length; i++) {
      const res = S.build(shelfFor(i));
      if (!res.ok) return { ok: false, msg: `Shelf ${i + 1} can't be crocheted yet: ${res.problems[0].msg}` };
      const list = st.shelves[i].books;
      const books = res.books.map(p => ({ kind: p.kind, label: S.label(list, p.book), name: p.name, genre: p.genre, hex: p.hex, from: p.from, to: p.to, width: p.width, height: p.height, lift: p.lift || 0, detail: p.detail || null }));
      // color names in the PDF: the background, and each B color by the genres (or knick-knacks) worked in it
      const names = { A0: 'Background' };
      res.plan.B.forEach((e, j) => { const end = j + 1 < res.plan.B.length ? res.plan.B[j + 1].row : Infinity;
        const who = [...new Set(books.filter(b => b.from >= e.row && b.from < end).map(b => (b.kind === 'knick' ? b.name : b.genre)).filter(Boolean))];
        if (who.length) names['B' + j] = who.join(' / '); });
      shelves.push({ res, X: res.X, plan: res.plan, names, books });
    }
    return { ok: true, shelves };
  }
  /* the shelf in the stitch-look preview, turned to stand up (row 1 at the left, the shelf bottom at the bottom).
     The BS at each row end and the row 0 chain are left out, because the envelope border hides them. */
  const PX = 9;   // pixels per stitch and per row, so the picture keeps the square 15 x 15 gauge
  function standingPreview(res) {
    const Rn = root.MosaicRender, C = root.MosaicColors, pad = 30, W = res.size.stitches, H = res.size.rows;
    const pv = Rn.drawPreview(res.X, { cw: PX, rh: PX, noLabel: true, rowRGB: r => C.hexToRgb(C.colorOf(res.plan, C.yarnOf(r), r)), chainRGB: C.hexToRgb(res.plan.A[0].hex) });
    const sw = W * PX, sh = H * PX, cv = document.createElement('canvas'); cv.width = sh; cv.height = sw;
    const g = cv.getContext('2d'); g.translate(sh, 0); g.rotate(Math.PI / 2); g.drawImage(pv, pad + PX, pad, sw, sh, 0, 0, sw, sh);
    return cv;
  }
  /* the whole bookshelf: every panel standing up in the shelf color, about 1" outside and a 1" board between shelves (two thin inside borders) */
  function bookshelfPicture(cvs) {
    const b = Math.round(PX * 15 / 4), w = cvs[0].width + 2 * b, ch = cvs[0].height, cv = document.createElement('canvas');
    cv.width = w; cv.height = cvs.length * ch + (cvs.length + 1) * b;
    const g = cv.getContext('2d'); g.fillStyle = st.shelfColor; g.fillRect(0, 0, cv.width, cv.height);
    cvs.forEach((c, i) => g.drawImage(c, b, b + i * (ch + b)));
    g.strokeStyle = 'rgba(0,0,0,.3)'; g.lineWidth = 2;
    for (let i = 1; i < cvs.length; i++) { const yy = Math.round(i * (ch + b) + b / 2); g.beginPath(); g.moveTo(0, yy); g.lineTo(w, yy); g.stroke(); }
    return cv;
  }
  const png = cv => { try { const u = cv && cv.toDataURL('image/png'); return typeof u === 'string' && u.startsWith('data:image/png') ? u : null; } catch (e) { return null; } };
  const halfIn = v => Math.round(v * 2) / 2, fmt = v => (Number.isInteger(v) ? String(v) : v.toFixed(1));
  function pdfSizeText() {
    const len = halfIn((st.length + 1) * 4 / 15), tall = halfIn((st.height + 2) * 4 / 15), N = st.shelves.length;
    return `${N} shel${N === 1 ? 'f' : 'ves'}, each ${st.height + 2} sts × ${st.length} rows. With the borders, the ${N === 1 ? 'shelf' : 'bookshelf'} is about ${fmt(halfIn(len + 2))}" wide × ${fmt(halfIn(N * tall + N + 1))}" tall (worsted #4, H hook, 15 sts × 15 rows = 4").`;
  }
  const pnote = h => { $('bsPdfNote').innerHTML = h; };
  function openPdf() {
    const data = pdfData(); if (!data.ok) return refuse(data.msg);
    $('bsPdfTitle').value = st.pdfTitle || ''; $('bsPdfShelf').value = st.shelfColor; $('bsPdfShelfName').value = st.shelfName || '';
    $('bsPdfSize').textContent = pdfSizeText(); pnote('');
    $('bsPdfDlg').showModal(); $('bsPdfDlg').scrollTop = 0;
  }
  async function makePdf() {
    const title = $('bsPdfTitle').value.trim(); if (!title) return pnote('Please type a title.');
    const sc = String($('bsPdfShelf').value || '').toLowerCase();
    st.pdfTitle = title; if (isHex(sc)) st.shelfColor = sc; st.shelfName = String($('bsPdfShelfName').value || '').trim(); save();
    const data = pdfData(); if (!data.ok) return pnote(`<b class="warn">${data.msg}</b>`);
    pnote('Making PDF…');
    try {
      const cvs = data.shelves.map(d => { try { return standingPreview(d.res); } catch (e) { root.console && console.warn('Shelf picture left out.', e); return null; } });
      data.shelves.forEach((d, i) => { const u = png(cvs[i]); if (u) Object.assign(d, { picture: u, pictureW: cvs[i].width, pictureH: cvs[i].height }); delete d.res; });
      let cover = null; try { if (cvs.every(Boolean)) cover = bookshelfPicture(cvs); } catch (e) { root.console && console.warn('Bookshelf picture left out.', e); }
      const coverUrl = png(cover);
      let logo = null; try { logo = await root.MosaicApp.getLogo(); } catch (e) { root.console && console.warn('Using the text brand mark because the logo could not be loaded.', e); }
      const doc = root.MosaicPDF.build({ title, shelves: data.shelves, background: st.background, shelfColor: st.shelfColor, shelfName: st.shelfName, logo,
        preview: coverUrl, previewW: cover && cover.width, previewH: cover && cover.height });
      doc.save(root.MosaicPDF.fileName(title)); $('bsPdfDlg').close();
    } catch (e) { root.console && console.error(e); pnote('Something went wrong: ' + e.message); }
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
      g.fillStyle = hexOf(b);
      if (S.isKnick(b)) { const up = base + (b.lift || 0); b.rows.forEach((line, r) => { for (let q = 0; q < line.length; q++) if (line[q] === '1' && H - up - 1 - q >= 0) g.fillRect(Math.floor((p.x0 + r) * sx), Math.floor((H - up - 1 - q) * sy), Math.ceil(sx), Math.ceil(sy)); }); }
      else g.fillRect(p.x0 * sx, top * sy, b.width * sx, (H - base - top) * sy); });
    const box = (k, color, w) => { const p = L.books[k], b = st.shelves[i].books[k], low = H - base - (S.isKnick(b) ? b.lift || 0 : 0), hi = Math.max(0, low - b.height);
      g.lineWidth = w * dpr; g.strokeStyle = color; g.strokeRect(p.x0 * sx + g.lineWidth / 2, hi * sy + g.lineWidth / 2, b.width * sx - g.lineWidth, (low - hi) * sy - g.lineWidth); };
    problemBooks.forEach(k => box(k, '#e0001b', 2));
    /* the selected book: a thin outline just OUTSIDE it, so none of the book is covered (her ask, Dec 13: on a small
       phone the old outline inside the book hid too much of it) */
    if (st.sel && st.sel.s === i && L.books[st.sel.b]) {
      const p = L.books[st.sel.b], bk = st.shelves[i].books[st.sel.b], low = H - base - (S.isKnick(bk) ? bk.lift || 0 : 0), hi = Math.max(0, low - bk.height);
      const lw = Math.max(1, Math.min(2, cell * 0.8)) * dpr, x0 = p.x0 * sx, x1 = p.x1 * sx, y0 = hi * sy, y1 = low * sy;
      const light = (h => 0.299 * parseInt(h.slice(1, 3), 16) + 0.587 * parseInt(h.slice(3, 5), 16) + 0.114 * parseInt(h.slice(5, 7), 16))(st.background) > 150;
      g.lineWidth = lw; g.strokeStyle = light ? '#125765' : '#ffffff';   // teal on a light background, white on a dark one
      g.strokeRect(x0 - lw / 2, y0 - lw / 2, x1 - x0 + lw, y1 - y0 + lw);
    }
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

  /* a small picture of a knick-knack standing on the shelf */
  function knickPic(k, cell) {
    const cv = el('canvas'), dpr = Math.min(3, root.devicePixelRatio || 1), W = k.width + 2, H = k.height + 2;
    cv.width = Math.round(W * cell * dpr); cv.height = Math.round(H * cell * dpr); cv.style.width = W * cell + 'px'; cv.style.height = H * cell + 'px';
    const g = cv.getContext('2d'), c = cell * dpr; g.fillStyle = st.background; g.fillRect(0, 0, cv.width, cv.height); g.fillStyle = k.hex;
    k.rows.forEach((line, r) => { for (let q = 0; q < line.length; q++) if (line[q] === '1') g.fillRect(Math.floor((r + 1) * c), Math.floor((H - 2 - q) * c), Math.ceil(c), Math.ceil(c)); });
    cv.setAttribute('aria-label', `Picture of ${k.name} standing on the shelf`); return cv;
  }
  function pickPanel(s) {
    const box = el('div', 'bookBox pickBox'); box.id = 'pickBox';
    const head = el('div', 'row'); head.append(el('b', '', `Add a knick-knack to shelf ${s + 1}`), btn('Close', 'sec', () => { st.pick = null; st.msg = ''; render(); }));
    box.append(head, el('p', 'small', 'Tap a saved piece to add it to this shelf panel, exactly as saved, in one color. Gray ones can\'t be added yet: tap one to see why. To make a piece into a knick-knack, open it in Design, tap Turn sideways (under Rows & columns), tap Fix if there are red squares, then Save design as piece.'));
    const lib = savedPieces();
    if (!lib.length) box.append(el('p', 'small warn', 'No saved pieces yet.'));
    const names = el('div', 'pickNames'); let shown = null;
    lib.forEach(p => {
      const t = tryPiece(p, s), key = p.id || p.name, b = btn(p.name || 'Piece', '', null); b.dataset.piece = key;
      if (!t.msg) { b.className = 'addKnickOk'; b.title = t.item ? `${t.item.width} rows × ${t.item.height} stitches` : ''; b.onclick = () => addKnick(s, p); }
      else { const on = st.why === key; b.className = on ? 'cant on' : 'cant'; b.setAttribute('aria-expanded', on ? 'true' : 'false');
        b.onclick = () => { st.why = st.why === key ? null : key; render(); }; if (on) shown = t; }
      names.append(b);
    });
    box.append(names);
    if (shown) { const why = el('div', 'pickItem'); why.append(el('p', 'small warn', shown.msg));
      if (shown.item) why.append(el('p', 'small', `It would be ${shown.item.width} rows along the shelf and ${shown.item.height} stitches tall.`));
      box.append(why); }
    return box;
  }
  function knickPanel() {
    const { s, b } = st.sel, bk = book(), list = st.shelves[s].books, box = el('div', 'bookBox'); box.id = 'bookBox';
    const head = el('div', 'row'); head.append(el('b', '', `Knick-knack "${bk.name}" on shelf ${s + 1}`), btn('Done', 'sec', () => { st.sel = null; st.msg = ''; render(); }));
    const info = el('p', 'small', `${bk.width} rows × ${bk.height} stitches. It's a copy of the saved piece, so changing the piece later won't change the shelf. Raise it to sit it higher up the shelf, like on a stand.`);
    const cRow = el('div', 'row'), lab = el('label', 'small hexLab'), inp = el('input'); inp.type = 'color'; inp.value = bk.hex; inp.id = 'kkColor';
    inp.onchange = () => setBook('hex', inp.value); lab.append(document.createTextNode('Color '), inp); cRow.append(lab);
    const mRow = el('div', 'row'); mRow.append(el('span', 'small lab', 'Move'));
    const l = btn('←', 'sec', () => moveBook(-1), 'Move left'), r = btn('→', 'sec', () => moveBook(1), 'Move right');
    const u = btn('↑ shelf', 'sec', () => moveShelf(-1), 'Move to the shelf above'), d = btn('↓ shelf', 'sec', () => moveShelf(1), 'Move to the shelf below');
    l.id = 'bkLeft'; r.id = 'bkRight'; u.id = 'bkUp'; d.id = 'bkDown';
    l.disabled = b === 0; r.disabled = b === list.length - 1; u.disabled = s === 0; d.disabled = s === st.shelves.length - 1;
    mRow.append(l, r, u, d);
    const lift = bk.lift || 0, most = Math.max(0, room() - bk.height);
    const hRow = el('div', 'row'); hRow.append(el('span', 'small lab', 'Height'));
    const dn = btn('Lower', 'sec', () => setBook('lift', lift - 1), 'Move it down 1 stitch'), up = btn('Raise', 'sec', () => setBook('lift', lift + 1), 'Move it up 1 stitch');
    const floor = btn('Back on the shelf', 'sec', () => setBook('lift', 0), 'Rest it on the bottom of the shelf');
    dn.id = 'kkLower'; up.id = 'kkRaise'; floor.id = 'kkFloor'; dn.disabled = lift <= 0; up.disabled = lift >= most; floor.disabled = lift <= 0;
    hRow.append(dn, up, el('span', 'small', lift ? `${lift} stitch${lift === 1 ? '' : 'es'} above the shelf (up to ${most})` : most ? `resting on the shelf (can go up ${most})` : 'resting on the shelf (no room to raise it)'));
    if (lift) hRow.append(floor);
    const xRow = el('div', 'row'); const rm = btn('Remove knick-knack', 'sec', removeBook); rm.id = 'bkRemove'; xRow.append(rm);
    box.append(head, info, cRow, mRow, hRow, xRow);
    return box;
  }

  function bookPanel() {
    if (S.isKnick(book())) return knickPanel();
    const { s, b } = st.sel, bk = book(), list = st.shelves[s].books, box = el('div', 'bookBox'); box.id = 'bookBox';
    const head = el('div', 'row'); head.append(el('b', '', `${nameOf(s, b)} on shelf ${s + 1}`), btn('Done', 'sec', () => { st.sel = null; st.msg = ''; render(); }));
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
    const dRow = el('div', 'row detailRow'); dRow.append(el('span', 'small lab', 'Detail'));
    if (bk.detail == null) { const a = btn('Add detail', 'sec', () => setDetail('random')); a.id = 'bkDetailAdd'; dRow.append(a, el('span', 'small', 'in the background color')); }
    else { S.DETAILS.forEach(d => { const x = btn(d.name, 'sec' + (d.id === bk.detail ? ' on' : '') + (d.min > bk.height ? ' cant' : ''), () => setDetail(d.id)); x.dataset.detail = d.id; dRow.append(x); });
      const rnd = btn('🎲', 'sec', () => setDetail('random'), 'Pick another at random'), rm = btn('Remove detail', 'sec', () => setDetail(null));
      rnd.id = 'bkDetailRandom'; rm.id = 'bkDetailRemove'; dRow.append(rnd, rm); }
    const xRow = el('div', 'row'); const rm = btn('Remove book', 'sec', removeBook); rm.id = 'bkRemove'; xRow.append(rm);
    box.append(head, gRow, wRow, hRow, dRow, mRow, xRow);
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
      const n = sh.books.length, nk = sh.books.filter(S.isKnick).length, nb = n - nk;
      card.append(el('div', 'small shelfInfo', `Shelf ${i + 1} · ${nb} book${nb === 1 ? '' : 's'}${nk ? ` · ${nk} knick-knack${nk === 1 ? '' : 's'}` : ''} · ${Math.max(0, free(i))} row${free(i) === 1 ? '' : 's'} free`));
      const pic = el('div', 'shelfPic'), cv = el('canvas'); cv.setAttribute('aria-label', `Picture of shelf ${i + 1}`);
      drawShelf(cv, i, cell, [...new Set(probs.filter(p => p.book != null).map(p => p.book))]);
      // tap a book to select it; tap it again (or empty space) to deselect and see the shelf with no outline
      cv.onclick = e => { const k = bookAt(cv, i, e.clientX), on = st.sel && st.sel.s === i && st.sel.b === k;
        if (k < 0 || on) { if (!st.sel) return; st.sel = null; } else { st.sel = { s: i, b: k }; st.pick = null; } st.msg = ''; render(); };
      pic.append(cv); card.append(pic);
      if (!n) card.append(el('p', 'small', 'No books yet. Tap Add book.'));
      probs.forEach(p => card.append(el('p', 'small warn', p.msg)));
      const row = el('div', 'row'); const add = btn('Add book', '', () => addBook(i)); add.className = 'addBook';
      const addK = btn('Add knick-knack', 'sec addKnick', () => { st.pick = st.pick === i ? null : i; st.why = null; st.msg = ''; render(); });
      const od = btn('Open in Design', 'sec openDesign', () => openInDesign(i)); od.disabled = !n;
      row.append(add, addK, od);
      if (st.shelves.length > 1) row.append(btn('Remove shelf', 'sec', () => change(() => { st.shelves.splice(i, 1); st.sel = null; st.pick = null; }, `Shelf ${i + 1} removed. Tap Undo to bring it back.`)));
      card.append(row);
      if (st.pick === i) card.append(pickPanel(i));
      else if (st.sel && st.sel.s === i && book()) card.append(bookPanel());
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
    $('shRandom').onclick = () => randomize();
    $('shAddShelf').onclick = () => { if (st.shelves.length >= MAX_SHELVES) return refuse(`A bookshelf can have up to ${MAX_SHELVES} shelves.`); change(() => { st.shelves.push({ books: [] }); st.sel = null; }, `Added shelf ${st.shelves.length + 1}.`); };
    $('shPdf').onclick = openPdf;
    $('bsPdfCancel').onclick = () => $('bsPdfDlg').close();
    $('bsPdfForm').onsubmit = ev => { ev.preventDefault(); return makePdf(); };
    $('shResetGenres').onclick = () => { if (JSON.stringify(st.genres) !== JSON.stringify(S.GENRES)) change(() => { st.genres = clone(S.GENRES); }, 'Genre colors are back to the starting colors.'); };
    let t = null; root.addEventListener('resize', () => { clearTimeout(t); t = setTimeout(() => { if (!$('bookshelfView').hidden) render(); }, 150); });
  }

  root.MosaicBookshelf = { show: render, state: st, layout, shelfFor, free, randomize, openInDesign, pdfData, openPdf, makePdf };
  if (typeof document !== 'undefined') init();
})(typeof window !== 'undefined' ? window : globalThis);
